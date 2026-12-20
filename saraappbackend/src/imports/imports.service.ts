import { createHash } from 'node:crypto';
import { Injectable, Logger, BadRequestException, ConflictException, Optional } from '@nestjs/common';
import { ImportStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import * as xlsx from 'xlsx';
import AdmZip from 'adm-zip';
import * as path from 'path';
import { ImageStorageService } from '../storage/image-storage.service';
import { optimizeProductImage } from '../storage/product-image.util';
import { GOLD_PURITIES, PRODUCT_TYPES, attributeSchema, productFacts } from '../search/product-facts.util';
import { CLEAR, DELETE, currentCells, fitsInCell, planEdit, type CurrentProduct, type EditRow, type ProductPatch } from './edit-plan.util';
import {
  ATTRIBUTE_PREFIX,
  COLUMNS,
  DIAMOND_QUALITIES,
  MAX_ROWS,
  SHEET_COLUMNS,
  lookalikeKey,
  matchImagesToSkus,
  planImport,
  readHeaders,
  type DuplicatePolicy,
  type ImportContext,
  type PlannedRow,
} from './import-plan.util';

type UploadedImage = { name: string; data: Buffer };
type ParsedFile = { type: 'ZIP' | 'EXCEL' | 'CSV'; rows: Array<{ row: number; values: Record<string, unknown> }> | null; headers: string[]; images: UploadedImage[] };
type ImportPlan = {
  file: ParsedFile;
  rows: PlannedRow[];
  unknownColumns: string[];
  /** SKU -> photo names, for products that will be written */
  images: Map<string, string[]>;
  unmatchedImages: string[];
};

/** A large sheet over a distant database takes a while; the whole import is one transaction. */
const TRANSACTION = { maxWait: 15_000, timeout: 10 * 60_000 };
/** One upload or undo at a time */
const IMPORT_LOCK = 727010;
const FINISHED = [ImportStatus.COMPLETED, ImportStatus.COMPLETED_WITH_ERRORS];
const EXCEL_TEXT_LIMIT_NOTE = 'Too long for Excel: edit it in the CMS. Leave this cell empty to keep the text.';

/** Everything the download and the comparison need to know about a product */
const PRODUCT_INCLUDE = {
  category: { select: { slug: true, attribute_schema: true } },
  collection: { select: { name: true } },
  components: { orderBy: { created_at: 'asc' } },
  branches: { include: { branch: { select: { code: true, status: true } } } },
  images: { select: { id: true } },
  jewelleryPieces: true,
  _count: { select: { invoiceItems: true, jewelleryPieces: true } },
} satisfies Prisma.ProductInclude;

/** The rows of the checked file the person chose, by Excel row number */
export interface EditChoices {
  replace: number[];
  add: number[];
  remove: number[];
}

interface ImportSummary {
  mode?: 'EDIT';
  created_ids?: string[];
  previous_values?: Array<Record<string, any>>;
  /** Latest change of the saved products at the end of the upload: anything later was done by someone else */
  written_until?: string;
  replaced?: number;
  deleted?: number;
  undone?: { at: string; by: string };
  [key: string]: unknown;
}

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private prisma: PrismaService,
    private readonly imageStorage: ImageStorageService,
    @Optional() private readonly pricingEngine?: PricingEngineService,
  ) {}

  /** Dry run: checks the file and reports what an import would do. Changes nothing. */
  async preview(file: Express.Multer.File, duplicates: DuplicatePolicy) {
    const report = this.report(await this.plan(file, duplicates));
    return { ...report, products_now: await this.countProducts() };
  }

  /**
   * Imports the file. Products are written in one transaction: either every valid row is saved or none is.
   * Rows with errors stop the import unless `skipInvalid` is set. Photos are stored after the products.
   */
  async processImport(file: Express.Multer.File, uploadedBy: string, options: { duplicates: DuplicatePolicy; skipInvalid?: boolean }) {
    const plan = await this.plan(file, options.duplicates);
    const invalid = plan.rows.filter((r) => r.action === 'error');
    if (invalid.length > 0 && !options.skipInvalid) {
      throw new BadRequestException(
        `${invalid.length} row(s) have errors, so nothing was imported. Correct them, or choose to import only the valid rows.`,
      );
    }

    const total = plan.file.rows ? plan.rows.length : plan.file.images.length;
    const record = await this.prisma.productImport.create({
      data: { file_name: file.originalname, file_type: plan.file.type, uploaded_by: uploadedBy, status: 'PROCESSING', total_records: total },
    });

    const problems = invalid.map((r) => ({ row: r.row, sku: r.sku, errors: r.errors }));
    try {
      const writes = plan.rows.filter((r) => r.product);
      const { created, previous, writtenUntil } = await this.writeProducts(writes);
      const photos = await this.writeImages(plan);
      problems.push(...photos.errors.map((e) => ({ row: 0, sku: e.sku, errors: [e.error] })));
      this.pricingEngine?.invalidateCache();

      return await this.prisma.productImport.update({
        where: { id: record.id },
        data: {
          status: problems.length > 0 ? 'COMPLETED_WITH_ERRORS' : 'COMPLETED',
          success_count: plan.file.rows ? writes.length : photos.saved,
          skipped_count: plan.rows.filter((r) => r.action === 'skip').length,
          warning_count: plan.rows.filter((r) => r.warnings.length > 0).length,
          error_count: problems.length,
          completed_at: new Date(),
          summary: {
            duplicates: options.duplicates,
            problems,
            // Recovery from a wrong import: the new product ids, and the old values of updated products
            created_ids: created,
            previous_values: previous,
            written_until: writtenUntil,
            replaced: writes.filter((r) => r.action === 'update').length,
          } as unknown as Prisma.InputJsonValue,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Import of ${file.originalname} failed, no product was changed: ${message}`);
      await this.prisma.productImport.update({
        where: { id: record.id },
        data: { status: 'FAILED', completed_at: new Date(), error_count: total, summary: { failure: message.slice(0, 1000) } },
      });
      throw new BadRequestException('The import failed and no product was changed. Please try again.');
    }
  }

  private report(plan: ImportPlan) {
    const count = (action: PlannedRow['action']) => plan.rows.filter((r) => r.action === action).length;
    return {
      total: plan.rows.length,
      to_create: count('create'),
      to_update: count('update'),
      to_skip: count('skip'),
      invalid: count('error'),
      unknown_columns: plan.unknownColumns,
      rows: plan.rows.map(({ row, sku, name, action, errors, warnings }) => ({ row, sku, name, action, errors, warnings })),
      images: {
        products: plan.images.size,
        files: [...plan.images.values()].reduce((sum, list) => sum + list.length, 0),
        unmatched: plan.unmatchedImages.slice(0, 200),
      },
    };
  }

  private async plan(file: Express.Multer.File, duplicates: DuplicatePolicy): Promise<ImportPlan> {
    const parsed = this.parse(file);
    const plan: ImportPlan = { file: parsed, rows: [], unknownColumns: [], images: new Map(), unmatchedImages: [] };

    if (parsed.rows) {
      const { mapped, unknown, missing } = readHeaders(parsed.headers);
      if (missing.length > 0) {
        throw new BadRequestException(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Use the template from Download Template.`);
      }
      if (parsed.rows.length === 0) throw new BadRequestException('The sheet has no product rows.');
      if (parsed.rows.length > MAX_ROWS) throw new BadRequestException(`The sheet has ${parsed.rows.length} rows; import at most ${MAX_ROWS} at a time.`);
      plan.unknownColumns = unknown;
      plan.rows = planImport(parsed.rows, mapped, await this.loadContext(), duplicates);
    }

    if (parsed.images.length > 0) {
      let skus: string[];
      if (parsed.rows) skus = plan.rows.filter((r) => r.product).map((r) => r.sku);
      else {
        // Photos only: existing products. Products that already have photos are replaced only with "update"
        const products = await this.prisma.product.findMany({
          where: { is_deleted: false, ...(duplicates === 'update' ? {} : { images: { none: {} } }) },
          select: { sku: true },
        });
        skus = products.map((p) => p.sku);
      }
      const matched = matchImagesToSkus(parsed.images.map((i) => i.name), skus);
      plan.images = matched.bySku;
      plan.unmatchedImages = matched.unmatched;
    }
    return plan;
  }

  private parse(file: Express.Multer.File): ParsedFile {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!['.xlsx', '.xls', '.csv', '.zip'].includes(extension)) {
      throw new BadRequestException('Invalid file format. Only ZIP, CSV and Excel files are allowed.');
    }
    try {
      if (extension !== '.zip') {
        return { type: extension === '.csv' ? 'CSV' : 'EXCEL', images: [], ...this.readSheet(file.buffer, extension) };
      }
      const entries = new AdmZip(file.buffer).getEntries().filter((e) => !e.isDirectory && !e.entryName.startsWith('__MACOSX'));
      const images = entries
        .filter((e) => /\.(jpe?g|png|webp)$/i.test(e.entryName))
        .map((e) => ({ name: path.basename(e.entryName), data: e.getData() }));
      const sheet = entries.find((e) => /\.(csv|xlsx|xls)$/i.test(e.entryName));
      if (sheet) return { type: 'ZIP', images, ...this.readSheet(sheet.getData(), path.extname(sheet.entryName).toLowerCase()) };
      if (images.length > 0) return { type: 'ZIP', images, rows: null, headers: [] };
    } catch (error) {
      this.logger.warn(`Could not read ${file.originalname}: ${error instanceof Error ? error.message : String(error)}`);
      throw new BadRequestException('The file could not be read. Is it a valid Excel, CSV or ZIP file?');
    }
    throw new BadRequestException('ZIP file must contain at least one .csv or .xlsx file, or images.');
  }

  private readSheet(data: Buffer, extension: string): Pick<ParsedFile, 'rows' | 'headers'> {
    // CSV values stay text, so a SKU such as 0012 keeps its zeros
    const book = extension === '.csv' ? xlsx.read(data.toString('utf8'), { type: 'string', raw: true }) : xlsx.read(data, { type: 'buffer' });
    const sheet = book.Sheets[book.SheetNames[0]];
    const [first] = xlsx.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    const headers = (first ?? []).map((h) => String(h)).filter((h) => h.trim() !== '');
    const rows = xlsx.utils.sheet_to_json<Record<string, unknown> & { __rowNum__: number }>(sheet, { defval: '' });
    return {
      headers,
      rows: rows
        .filter((r) => headers.some((h) => String(r[h] ?? '').trim() !== ''))
        .map((r) => ({ row: r.__rowNum__ + 1, values: Object.fromEntries(headers.map((h) => [h, r[h]])) })),
    };
  }

  private async loadContext(): Promise<ImportContext & { products: CurrentProduct[] }> {
    const [categories, collections, branches, owners, products, rates] = await Promise.all([
      this.prisma.category.findMany({ select: { id: true, name: true, slug: true, parent_id: true, attribute_schema: true }, orderBy: { status: 'asc' } }),
      this.prisma.collection.findMany({ select: { id: true, name: true, slug: true } }),
      this.prisma.branch.findMany({ select: { id: true, code: true, name: true } }),
      this.prisma.product.findMany({ select: { id: true, sku: true, slug: true, category_id: true, is_deleted: true } }),
      this.prisma.product.findMany({ where: { is_deleted: false }, include: PRODUCT_INCLUDE, orderBy: { sku: 'asc' } }) as unknown as Promise<CurrentProduct[]>,
      this.missingRates(),
    ]);
    const lookalikes = new Map<string, string>();
    for (const p of products) {
      const facts = productFacts(p);
      const key = lookalikeKey(p.name, facts.primary_metal, facts.purity, facts.net_weight);
      if (key && !lookalikes.has(key)) lookalikes.set(key, p.sku);
    }
    return {
      categories,
      collections,
      branches,
      existing: new Map(owners.map((p) => [p.sku, p])),
      slugs: new Map(owners.map((p) => [p.slug, p.sku])),
      missingRates: rates,
      lookalikes,
      products,
    };
  }

  private async missingRates(): Promise<Map<string, string>> {
    const missing = new Map<string, string>();
    const all = [
      ...GOLD_PURITIES.map((p) => ['GOLD', p]),
      ['SILVER', '92.5'],
      ['SILVER', '999'],
      ['PLATINUM', '950'],
      ...['STANDARD', ...DIAMOND_QUALITIES].map((q) => ['DIAMOND', q]),
    ];
    for (const [material, purity] of all) {
      try {
        await this.pricingEngine?.assertRatesSet([{ material, purity }]);
      } catch (error) {
        missing.set(`${material} ${purity}`, error instanceof Error ? error.message : 'The price of this metal is not set');
      }
    }
    return missing;
  }

  private async writeProducts(rows: PlannedRow[]) {
    return this.write(
      rows.map((r) => ({ sku: r.sku, existingId: r.existingId, restores: r.restores, product: r.product })),
    );
  }

  /**
   * Saves all products in one transaction and remembers what they were before, for Undo.
   * `seen` holds the last change the person saw of each product: if one changed since, nothing is saved.
   */
  private async write(writes: Write[], seen?: Map<string, Date>) {
    const created: string[] = [];
    const previous: unknown[] = [];
    if (writes.length === 0) return { created, previous, writtenUntil: undefined };
    const ids = writes.flatMap((w) => (w.existingId ? [w.existingId] : []));

    const writtenUntil = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${IMPORT_LOCK}::bigint)`;
      if (ids.length > 0) await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" IN (${Prisma.join(ids)}) FOR UPDATE`;
      const before = new Map(
        (await tx.product.findMany({ where: { id: { in: ids } }, include: { components: true, branches: true, images: true } })).map((p) => [p.id, p]),
      );
      for (const [id, date] of seen ?? []) {
        if (ids.includes(id) && before.get(id)?.updated_at.getTime() !== date.getTime()) throw new ConflictException(CHECK_AGAIN);
      }

      for (const w of writes) {
        const old = w.existingId ? before.get(w.existingId) : undefined;
        if (old) previous.push(JSON.parse(JSON.stringify(old)));
        if (w.remove) {
          await tx.product.update({ where: { id: old!.id }, data: { is_deleted: true } });
        } else if (w.patch) {
          await tx.product.update({ where: { id: old!.id }, data: patchData(old!, w.patch) });
        } else if (old) {
          await tx.product.update({ where: { id: old.id }, data: wholeProductData(old, w.product!, Boolean(w.restores)) });
        } else {
          const { fields, slug, metadata, attributes, branchIds, components, imageUrl } = w.product!;
          const product = await tx.product.create({
            data: {
              ...fields,
              sku: w.sku,
              slug: slug!,
              metadata: metadata as Prisma.InputJsonObject,
              ...(attributes ? { attributes } : {}),
              ...(branchIds?.length ? { branches: { create: branchIds.map((branch_id) => ({ branch_id, stock_quantity: 1 })) } } : {}),
              ...(components ? { components: { create: components as never } } : {}),
              ...(imageUrl ? { images: { create: [{ image_url: imageUrl, is_primary: true }] } } : {}),
            } as unknown as Prisma.ProductCreateInput,
          });
          created.push(product.id);
        }
      }
      const last = await tx.product.aggregate({ where: { id: { in: [...ids, ...created] } }, _max: { updated_at: true } });
      return last._max.updated_at?.toISOString();
    }, TRANSACTION);
    return { created, previous, writtenUntil };
  }

  // ---------------------------------------------------------------- Edit existing products with the downloaded Excel

  /** Excel with every product and its current details, in the columns the upload reads. */
  async exportAll(): Promise<Buffer> {
    const ctx = await this.loadContext();
    const attributes = [...new Set(ctx.categories.flatMap((c) => attributeSchema(c.attribute_schema).map((a) => a.label)))];
    const columns = [
      { key: 'action', header: SHEET_COLUMNS.action },
      ...COLUMNS.filter((c) => c.key !== 'image_url').map(({ key, header }) => ({ key, header })),
      ...attributes.map((a) => ({ key: `${ATTRIBUTE_PREFIX}${a}`, header: `Attribute: ${a}` })),
      ...(['current_price', 'photos', 'last_changed', 'product_id'] as const).map((key) => ({ key, header: SHEET_COLUMNS[key] })),
    ];
    const priced = new Map(((await this.pricingEngine?.enrichProductsWithPricing(ctx.products as never)) ?? []).map((p: { id: string; price: number }) => [p.id, p.price]));
    const tooLong: string[][] = [];

    const rows = ctx.products.map((p) => {
      const cells = currentCells(p, ctx);
      const price = priced.get(p.id);
      const extra: Record<string, string | number> = {
        current_price: price ? price : 'On request',
        photos: p.images.length,
        last_changed: p.updated_at.toISOString(),
        product_id: p.id,
      };
      return columns.map(({ key, header }) => {
        if (key in extra) return extra[key];
        const value = cells.get(key) ?? '';
        if (!fitsInCell(value)) {
          tooLong.push([p.sku, header, EXCEL_TEXT_LIMIT_NOTE]);
          return '';
        }
        // Weights and amounts as numbers, so they can be sorted and calculated; codes stay text
        return /weight|making|charge/.test(key) && value !== '' ? Number(value) : value;
      });
    });

    const sheet = xlsx.utils.aoa_to_sheet([columns.map((c) => c.header), ...rows]);
    sheet['!cols'] = columns.map(({ key, header }) => ({ wch: key === 'description' ? 40 : key === 'name' ? 28 : Math.max(12, header.length + 2) }));
    sheet['!autofilter'] = { ref: xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: columns.length - 1 } }) };
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, sheet, 'Products');
    xlsx.utils.book_append_sheet(
      book,
      this.helpSheet(attributes, [
        ['Empty cell', '', 'Nothing changes. The product keeps its value.'],
        [`${CLEAR} in a cell`, '', 'Makes this value empty.'],
        [`${DELETE} in the column Action`, '', 'Deletes the product, after you confirm it on the check page. Taking a row out of this file does not delete anything.'],
        ['New product', '', 'Add a row at the end and leave Product ID empty.'],
        ['Do not change', '', 'Product ID and Last Changed. They connect the row with its product.'],
        ['Only for information', '', 'Current Price, Number of Photos and Slug.'],
        ...tooLong,
      ]),
      'How to fill',
    );
    xlsx.utils.book_append_sheet(book, await this.allowedSheet(), 'Allowed values');
    return xlsx.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
  }

  /** Compares the edited Excel with the CMS. Changes nothing. `check` must be sent back with the choices. */
  async previewEdit(file: Express.Multer.File, role: string) {
    const { rows, unknownColumns, unmatchedImages, total, check } = await this.planEditFile(file, role);
    const count = (action: EditRow['action']) => rows.filter((r) => r.action === action).length;
    return {
      check,
      products_now: total,
      summary: { rows: rows.length, create: count('create'), update: count('update'), unchanged: count('unchanged'), delete: count('delete'), invalid: count('error') },
      unknown_columns: unknownColumns,
      unmatched_images: unmatchedImages.slice(0, 200),
      // Products without a change are only counted
      rows: rows
        .filter((r) => r.action !== 'unchanged')
        .map(({ row, sku, name, action, errors, warnings, changes, stale, restores }) => ({ row, sku, name, action, errors, warnings, changes, stale: Boolean(stale), restores: Boolean(restores) })),
    };
  }

  /** Saves the rows the person chose. Everything else in the file is left as it is. */
  async processEdit(file: Express.Multer.File, actor: { userId: string; role: string }, check: string, choices: EditChoices) {
    const plan = await this.planEditFile(file, actor.role);
    if (plan.check !== check) throw new ConflictException(CHECK_AGAIN);
    const chosen = plan.rows.filter(
      (r) =>
        (r.action === 'update' && choices.replace.includes(r.row)) ||
        (r.action === 'create' && choices.add.includes(r.row)) ||
        (r.action === 'delete' && choices.remove.includes(r.row)),
    );
    const wanted = new Set([...choices.replace, ...choices.add, ...choices.remove]);
    if (chosen.length !== wanted.size) throw new ConflictException(CHECK_AGAIN);
    if (chosen.length === 0) throw new BadRequestException('Choose at least one product.');
    const count = (action: EditRow['action']) => chosen.filter((r) => r.action === action).length;

    const record = await this.prisma.productImport.create({
      data: { file_name: file.originalname, file_type: plan.type, uploaded_by: actor.userId, status: 'PROCESSING', total_records: plan.rows.length },
    });
    try {
      const { created, previous, writtenUntil } = await this.write(
        chosen.map((r) => ({ sku: r.sku, existingId: r.existingId, restores: r.restores, product: r.product, patch: r.patch, remove: r.action === 'delete' })),
        plan.seen,
      );
      const skus = new Set(chosen.filter((r) => r.action !== 'delete').map((r) => r.newSku));
      const photos = await this.writeImages({ ...plan, images: new Map([...plan.images].filter(([sku]) => skus.has(sku))) });
      this.pricingEngine?.invalidateCache();
      const problems = photos.errors.map((e) => ({ row: 0, sku: e.sku, errors: [e.error] }));
      const summary: ImportSummary = {
        mode: 'EDIT',
        problems,
        created_ids: created,
        previous_values: previous as ImportSummary['previous_values'],
        written_until: writtenUntil,
        replaced: count('update'),
        deleted: count('delete'),
      };
      await this.prisma.productImport.update({
        where: { id: record.id },
        data: {
          status: problems.length > 0 ? 'COMPLETED_WITH_ERRORS' : 'COMPLETED',
          success_count: chosen.length,
          skipped_count: plan.rows.length - chosen.length,
          warning_count: chosen.filter((r) => r.warnings.length > 0).length,
          error_count: problems.length,
          completed_at: new Date(),
          summary: summary as unknown as Prisma.InputJsonObject,
        },
      });
      return {
        replaced: count('update'),
        added: count('create'),
        deleted: count('delete'),
        kept: plan.rows.filter((r) => r.action === 'update').length - count('update'),
        products_before: plan.total,
        products_now: await this.countProducts(),
        problems,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Editing products with ${file.originalname} failed, no product was changed: ${message}`);
      await this.prisma.productImport.update({
        where: { id: record.id },
        data: { status: 'FAILED', completed_at: new Date(), error_count: chosen.length, summary: { failure: message.slice(0, 1000) } },
      });
      if (error instanceof ConflictException) throw error;
      throw new BadRequestException('The upload failed and no product was changed. Please try again.');
    }
  }

  private async planEditFile(file: Express.Multer.File, role: string) {
    const parsed = this.parse(file);
    if (!parsed.rows) throw new BadRequestException('Upload the Excel from "Download all products". Photos can be added to it in one ZIP.');
    const { mapped, unknown, missing } = readHeaders(parsed.headers);
    if (missing.includes('SKU')) throw new BadRequestException('The column SKU is missing. Use the Excel from "Download all products".');
    if (parsed.rows.length === 0) throw new BadRequestException('The sheet has no product rows.');
    if (parsed.rows.length > MAX_ROWS) throw new BadRequestException(`The sheet has ${parsed.rows.length} rows; upload at most ${MAX_ROWS} at a time.`);

    const skuHeader = [...mapped].find(([, key]) => key === 'sku')![0];
    const { bySku, unmatched } = matchImagesToSkus(
      parsed.images.map((i) => i.name),
      parsed.rows.map((r) => String(r.values[skuHeader] ?? '').trim()).filter(Boolean),
    );
    const ctx = await this.loadContext();
    const planned = planEdit(parsed.rows, mapped, ctx, ctx.products, {
      canDelete: role === Role.ADMIN || role === Role.SUPER_ADMIN,
      photos: new Map([...bySku].map(([sku, names]) => [sku, names.length])),
    });
    const rows = planned.map((r) => ({ ...r, newSku: (r.patch?.fields.sku as string | undefined) ?? r.sku }));
    const seen = new Map(ctx.products.filter((p) => rows.some((r) => r.existingId === p.id)).map((p) => [p.id, p.updated_at]));
    // If the file, the products or the rules changed after the check, this is another number and nothing is saved
    const check = createHash('sha256')
      .update(JSON.stringify(rows.map((r) => [r.row, r.action, r.existingId, r.changes, r.errors, r.existingId ? seen.get(r.existingId) : null, r.product, r.patch])))
      .digest('hex');
    return { file: parsed, type: parsed.type, rows, seen, check, unknownColumns: unknown, images: bySku, unmatchedImages: unmatched, total: ctx.products.length };
  }

  // ---------------------------------------------------------------- Undo

  countProducts() {
    return this.prisma.product.count({ where: { is_deleted: false } });
  }

  /** The latest finished upload and whether it can be undone. */
  async lastImport() {
    const last = await this.findLast();
    if (!last) return null;
    const summary = (last.summary ?? {}) as ImportSummary;
    return {
      id: last.id,
      file_name: last.file_name,
      started_at: last.started_at,
      uploaded_by: last.uploader.name,
      added: summary.created_ids?.length ?? 0,
      replaced: summary.replaced ?? (summary.previous_values?.length ?? 0) - (summary.deleted ?? 0),
      deleted: summary.deleted ?? 0,
      undone: summary.undone ?? null,
      // Uploads from before this function existed did not store enough to undo them safely
      can_undo: !summary.undone && Boolean(summary.written_until),
    };
  }

  private findLast() {
    return this.prisma.productImport.findFirst({
      where: { status: { in: FINISHED } },
      orderBy: { started_at: 'desc' },
      include: { uploader: { select: { name: true } } },
    });
  }

  /**
   * Puts every product of the latest upload back as it was: old values return, added products go, deleted ones come back.
   * Products changed since the upload are named first; with `force` those later changes are lost too.
   */
  async undo(id: string, actor: { userId: string }, force: boolean) {
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${IMPORT_LOCK}::bigint)`;
      const last = await tx.productImport.findFirst({ where: { status: { in: FINISHED } }, orderBy: { started_at: 'desc' } });
      if (!last || last.id !== id) throw new ConflictException('Only the last upload can be undone.');
      const summary = (last.summary ?? {}) as ImportSummary;
      const created = summary.created_ids ?? [];
      const previous = summary.previous_values ?? [];
      if (summary.undone) throw new ConflictException('This upload was already undone.');
      if (!summary.written_until) throw new ConflictException('This upload cannot be undone.');

      const now = await tx.product.findMany({
        where: { id: { in: [...created, ...previous.map((p) => p.id as string)] } },
        select: { id: true, sku: true, updated_at: true, _count: { select: { invoiceItems: true, jewelleryPieces: true } } },
      });
      const used = now.filter((p) => created.includes(p.id) && (p._count.invoiceItems > 0 || p._count.jewelleryPieces > 0));
      if (used.length > 0) {
        throw new ConflictException(`This upload cannot be undone: ${names(used)} was added by it and is already on a bill or has a tagged piece.`);
      }
      const until = new Date(summary.written_until).getTime();
      const changed = now.filter((p) => p.updated_at.getTime() > until);
      if (changed.length > 0 && !force) {
        throw new ConflictException({ statusCode: 409, code: 'CHANGED_SINCE', message: `${names(changed)} changed after this upload. Undo also removes those later changes.` });
      }

      await tx.product.deleteMany({ where: { id: { in: created } } });
      const there = new Set(now.map((p) => p.id));
      const gone: string[] = [];
      for (const old of previous) {
        if (!there.has(old.id as string)) {
          gone.push(old.sku as string); // deleted for good in the CMS since
          continue;
        }
        const { id: productId, components, branches, images, created_at: _created, updated_at: _updated, metadata, attributes, ...fields } = old;
        const json = (v: unknown) => (v === null || v === undefined ? Prisma.DbNull : (v as Prisma.InputJsonValue));
        const own = (rows: Array<Record<string, unknown>>): Array<Record<string, unknown>> => rows.map(({ product_id: _p, ...r }) => ({ ...r, ...('metadata' in r ? { metadata: json(r.metadata) } : {}) }));
        await tx.product.update({
          where: { id: productId as string },
          data: {
            ...fields,
            metadata: json(metadata),
            attributes: json(attributes),
            components: { deleteMany: {}, create: own(components) as never },
            branches: { deleteMany: {}, create: own(branches).map(({ branch_id, ...r }) => ({ ...r, branch: { connect: { id: branch_id } } })) as never },
            images: { deleteMany: {}, create: own(images) as never },
          } as Prisma.ProductUpdateInput,
        });
      }
      await tx.productImport.update({
        where: { id },
        data: { summary: { ...summary, undone: { at: new Date().toISOString(), by: actor.userId } } as unknown as Prisma.InputJsonObject },
      });
      return { removed: created.length, restored: previous.length - gone.length, not_found: gone };
    }, TRANSACTION);
    this.pricingEngine?.invalidateCache();
    return result;
  }

  private async writeImages(plan: Pick<ImportPlan, 'file' | 'images'>) {
    const errors: Array<{ sku: string; error: string }> = [];
    let saved = 0;
    if (plan.images.size === 0) return { errors, saved };
    const files = new Map(plan.file.images.map((i) => [i.name, i.data]));
    const products = await this.prisma.product.findMany({ where: { sku: { in: [...plan.images.keys()] } }, select: { id: true, sku: true } });

    for (const product of products) {
      const names = plan.images.get(product.sku)!;
      try {
        // Store every image first: if one fails, the product keeps its current images
        const urls: string[] = [];
        for (const name of names) {
          const image = await optimizeProductImage(name, files.get(name)!);
          urls.push(await this.imageStorage.save('products', name, image.data, image.extension));
        }
        await this.prisma.$transaction([
          this.prisma.productImage.deleteMany({ where: { product_id: product.id } }),
          this.prisma.productImage.createMany({
            data: urls.map((image_url, i) => ({ product_id: product.id, image_url, sort_order: i, is_primary: i === 0 })),
          }),
        ]);
        saved += urls.length;
      } catch (error) {
        errors.push({ sku: product.sku, error: `Images not saved: ${error instanceof Error ? error.message : String(error)}` });
      }
    }
    return { errors, saved };
  }

  /** The Excel template: a sample row, an explanation of every column and the values the CMS accepts today. */
  async template(): Promise<Buffer> {
    const categories = await this.prisma.category.findMany({ where: { status: 'ACTIVE' } });
    const attributes = [...new Set(categories.flatMap((c) => attributeSchema(c.attribute_schema).map((a) => a.label)))];
    const headers = [...COLUMNS.map((c) => c.header), ...attributes.map((a) => `Attribute: ${a}`)];
    const sheet = xlsx.utils.aoa_to_sheet([headers, [...COLUMNS.map((c) => c.sample), ...attributes.map((a) => (a === 'Ring size' ? '12' : ''))]]);
    sheet['!cols'] = headers.map((h) => ({ wch: Math.max(14, h.length + 2) }));

    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, sheet, 'Products');
    xlsx.utils.book_append_sheet(book, this.helpSheet(attributes, [['The sample row (SAMPLE-001) is never imported.']]), 'How to fill');
    xlsx.utils.book_append_sheet(book, await this.allowedSheet(), 'Allowed values');
    return xlsx.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  private helpSheet(attributes: string[], notes: string[][]) {
    const help = xlsx.utils.aoa_to_sheet([
      ...notes,
      [],
      ['Column', 'Required', 'How to fill it in'],
      ...COLUMNS.map((c) => [c.header, c.required ? 'Yes' : '', c.help]),
      ...attributes.map((a) => [`Attribute: ${a}`, '', 'Only for categories with this filter, see "Allowed values"']),
    ]);
    help['!cols'] = [{ wch: 30 }, { wch: 10 }, { wch: 110 }];
    return help;
  }

  /** The values the CMS accepts today. */
  private async allowedSheet() {
    const [categories, collections, branches] = await Promise.all([
      this.prisma.category.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } }),
      this.prisma.collection.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } }),
      this.prisma.branch.findMany({ where: { status: 'ACTIVE' }, orderBy: { code: 'asc' } }),
    ]);
    const parentName = new Map(categories.map((c) => [c.id, c.name]));
    const lists: Array<[string, string[]]> = [
      ['Category', categories.filter((c) => !c.parent_id).map((c) => c.name)],
      ['Subcategory (of)', categories.filter((c) => c.parent_id).map((c) => `${c.name} (${parentName.get(c.parent_id!) ?? ''})`)],
      ['Collection', collections.map((c) => c.name)],
      ['Metal', ['Gold', 'Silver', 'Platinum', 'Diamond']],
      ['Gold purity', [...GOLD_PURITIES]],
      ['Silver purity', ['92.5', '999']],
      ['Platinum purity', ['950']],
      ['Diamond quality', [...DIAMOND_QUALITIES]],
      ['Product Type', [...PRODUCT_TYPES]],
      ['Status', ['ACTIVE', 'DRAFT', 'INACTIVE']],
      ['Available At', branches.map((b) => b.code)],
      ['Filter attributes', categories.flatMap((c) => attributeSchema(c.attribute_schema).map((a) => `${c.name}: ${a.label}`))],
    ];
    const rows = Math.max(...lists.map(([, v]) => v.length));
    const allowed = xlsx.utils.aoa_to_sheet([lists.map(([h]) => h), ...Array.from({ length: rows }, (_, i) => lists.map(([, v]) => v[i] ?? ''))]);
    allowed['!cols'] = lists.map(([h, v]) => ({ wch: Math.max(h.length, ...v.map((x) => x.length)) + 2 }));
    return allowed;
  }

  async findAll(page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;
    const [total, items] = await Promise.all([
      this.prisma.productImport.count(),
      this.prisma.productImport.findMany({
        skip,
        take: limit,
        orderBy: { started_at: 'desc' },
        // Without the summary, which can be large; findOne has it
        select: {
          id: true,
          file_name: true,
          file_type: true,
          total_records: true,
          success_count: true,
          warning_count: true,
          error_count: true,
          skipped_count: true,
          uploaded_by: true,
          started_at: true,
          completed_at: true,
          status: true,
          uploader: {
            select: { id: true, name: true, email: true },
          },
        },
      }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string) {
    return this.prisma.productImport.findUnique({
      where: { id },
      include: {
        uploader: {
          select: { id: true, name: true, email: true },
        },
      },
    });
  }
}

const CHECK_AGAIN = 'A product changed after you checked the file, so nothing was saved. Please check the file again.';

interface Write {
  sku: string;
  existingId?: string;
  restores?: boolean;
  product?: PlannedRow['product'];
  patch?: ProductPatch;
  remove?: boolean;
}
type OldProduct = Prisma.ProductGetPayload<{ include: { components: true; branches: true; images: true } }>;

const names = (products: Array<{ sku: string }>) =>
  products.slice(0, 5).map((p) => p.sku).join(', ') + (products.length > 5 ? ` and ${products.length - 5} more` : '');

/** Writes only the details that differ. Stock numbers of branches that stay are kept. */
function patchData(old: OldProduct, patch: ProductPatch): Prisma.ProductUpdateInput {
  const metadata = { ...(old.metadata as object | null) } as Record<string, unknown>;
  for (const key of patch.removeMetadata) delete metadata[key];
  Object.assign(metadata, patch.metadata);
  const attributes = { ...(old.attributes as object | null) } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch.attributes)) {
    if (value === null) delete attributes[key];
    else attributes[key] = value;
  }
  const wanted = patch.branchIds;
  return {
    ...patch.fields,
    updated_at: new Date(),
    ...(patch.removeMetadata.length || Object.keys(patch.metadata).length ? { metadata: metadata as Prisma.InputJsonObject } : {}),
    ...(Object.keys(patch.attributes).length ? { attributes: attributes as Prisma.InputJsonObject } : {}),
    ...(wanted
      ? {
          branches: {
            deleteMany: { branch_id: { notIn: wanted } },
            updateMany: { where: { branch_id: { in: wanted } }, data: { availability_status: 'ACTIVE' } },
            create: wanted.filter((id) => !old.branches.some((b) => b.branch_id === id)).map((branch_id) => ({ stock_quantity: 1, branch: { connect: { id: branch_id } } })),
          },
        }
      : {}),
    ...(patch.components ? { components: { deleteMany: {}, create: patch.components as never } } : {}),
    ...(patch.imageUrl ? { images: { create: [{ image_url: patch.imageUrl, is_primary: true }] } } : {}),
  } as Prisma.ProductUpdateInput;
}

/** A whole row over an existing product. A product that was deleted starts empty again, only its photos stay. */
function wholeProductData(old: OldProduct, product: NonNullable<PlannedRow['product']>, restores: boolean): Prisma.ProductUpdateInput {
  const { fields, metadata, attributes, branchIds, components, imageUrl } = product;
  const empty = {
    description: null, short_description: null, keywords: [], category_id: null, collection_id: null, brand: null,
    product_type: 'JEWELLERY', status: 'ACTIVE', is_featured: false, gross_weight: null, net_weight: null,
  };
  const replaced = <T>(rows: T[] | undefined) => (rows?.length || restores ? { deleteMany: {}, create: rows ?? [] } : undefined);
  return {
    ...(restores ? empty : {}),
    ...fields,
    is_deleted: false,
    metadata: { ...(restores ? {} : (old.metadata as object | null)), ...metadata } as Prisma.InputJsonObject,
    attributes: restores && !attributes ? Prisma.DbNull : attributes ? { ...(restores ? {} : (old.attributes as object | null)), ...attributes } : undefined,
    branches: replaced(branchIds?.map((branch_id) => ({ branch_id, stock_quantity: 1 }))),
    components: replaced(components),
    // A photo link only fills a gap: existing photos are never replaced by a sheet
    images: imageUrl && old.images.length === 0 ? { create: [{ image_url: imageUrl, is_primary: true }] } : undefined,
  } as unknown as Prisma.ProductUpdateInput;
}
