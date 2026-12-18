import { Injectable, Logger, BadRequestException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import * as xlsx from 'xlsx';
import AdmZip from 'adm-zip';
import * as path from 'path';
import { ImageStorageService } from '../storage/image-storage.service';
import { optimizeProductImage } from '../storage/product-image.util';
import { GOLD_PURITIES, PRODUCT_TYPES, attributeSchema } from '../search/product-facts.util';
import {
  COLUMNS,
  MAX_ROWS,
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
    return this.report(await this.plan(file, duplicates));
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
      const { created, previous } = await this.writeProducts(writes);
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

  private async loadContext(): Promise<ImportContext> {
    const [categories, collections, branches, products, rates] = await Promise.all([
      this.prisma.category.findMany({ select: { id: true, name: true, slug: true, parent_id: true, attribute_schema: true }, orderBy: { status: 'asc' } }),
      this.prisma.collection.findMany({ select: { id: true, name: true, slug: true } }),
      this.prisma.branch.findMany({ select: { id: true, code: true, name: true } }),
      this.prisma.product.findMany({ select: { id: true, sku: true, slug: true, category_id: true } }),
      this.missingRates(),
    ]);
    return {
      categories,
      collections,
      branches,
      existing: new Map(products.map((p) => [p.sku, p])),
      slugs: new Map(products.map((p) => [p.slug, p.sku])),
      missingRates: rates,
    };
  }

  private async missingRates(): Promise<Map<string, string>> {
    const missing = new Map<string, string>();
    const all = [...GOLD_PURITIES.map((p) => ['GOLD', p]), ['SILVER', '92.5'], ['SILVER', '999'], ['PLATINUM', '950']];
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
    const created: string[] = [];
    const previous: unknown[] = [];
    if (rows.length === 0) return { created, previous };

    const ids = rows.flatMap((r) => (r.existingId ? [r.existingId] : []));
    const before = new Map(
      (await this.prisma.product.findMany({ where: { id: { in: ids } }, include: { components: true, branches: true, images: true } })).map((p) => [p.id, p]),
    );

    await this.prisma.$transaction(async (tx) => {
      for (const row of rows) {
        const { fields, slug, metadata, attributes, branchIds, components, imageUrl } = row.product!;
        const old = row.existingId ? before.get(row.existingId) : undefined;
        const data = {
          ...fields,
          is_deleted: false,
          metadata: { ...(old?.metadata as object | undefined), ...metadata } as Prisma.InputJsonValue,
          ...(attributes ? { attributes: { ...(old?.attributes as object | undefined), ...attributes } as Prisma.InputJsonValue } : {}),
        };
        const related = (replace: boolean) => ({
          ...(branchIds?.length
            ? { branches: { ...(replace ? { deleteMany: {} } : {}), create: branchIds.map((branch_id) => ({ branch_id, stock_quantity: 1 })) } }
            : {}),
          ...(components ? { components: { ...(replace ? { deleteMany: {} } : {}), create: components as never } } : {}),
        });
        if (old) {
          previous.push(JSON.parse(JSON.stringify(old)));
          // A photo link only fills a gap: existing photos are never replaced by a sheet
          const image = imageUrl && old.images.length === 0 ? { images: { create: [{ image_url: imageUrl, is_primary: true }] } } : {};
          await tx.product.update({ where: { id: old.id }, data: { ...data, ...related(true), ...image } as Prisma.ProductUpdateInput });
        } else {
          const product = await tx.product.create({
            data: {
              ...data,
              sku: row.sku,
              slug: slug!,
              ...related(false),
              ...(imageUrl ? { images: { create: [{ image_url: imageUrl, is_primary: true }] } } : {}),
            } as unknown as Prisma.ProductCreateInput,
          });
          created.push(product.id);
        }
      }
    }, TRANSACTION);
    return { created, previous };
  }

  private async writeImages(plan: ImportPlan) {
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
    const [categories, collections, branches] = await Promise.all([
      this.prisma.category.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } }),
      this.prisma.collection.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' } }),
      this.prisma.branch.findMany({ where: { status: 'ACTIVE' }, orderBy: { code: 'asc' } }),
    ]);
    const attributes = [...new Set(categories.flatMap((c) => attributeSchema(c.attribute_schema).map((a) => a.label)))];
    const headers = [...COLUMNS.map((c) => c.header), ...attributes.map((a) => `Attribute: ${a}`)];
    const sheet = xlsx.utils.aoa_to_sheet([headers, [...COLUMNS.map((c) => c.sample), ...attributes.map((a) => (a === 'Ring size' ? '12' : ''))]]);
    sheet['!cols'] = headers.map((h) => ({ wch: Math.max(14, h.length + 2) }));

    const help = xlsx.utils.aoa_to_sheet([
      ['Column', 'Required', 'How to fill it in'],
      ...COLUMNS.map((c) => [c.header, c.required ? 'Yes' : '', c.help]),
      ...attributes.map((a) => [`Attribute: ${a}`, '', 'Only for categories with this filter, see "Allowed values"']),
      [],
      ['The sample row (SAMPLE-001) is never imported.'],
    ]);
    help['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 100 }];

    const parentName = new Map(categories.map((c) => [c.id, c.name]));
    const lists: Array<[string, string[]]> = [
      ['Category', categories.filter((c) => !c.parent_id).map((c) => c.name)],
      ['Subcategory (of)', categories.filter((c) => c.parent_id).map((c) => `${c.name} (${parentName.get(c.parent_id!) ?? ''})`)],
      ['Collection', collections.map((c) => c.name)],
      ['Metal', ['Gold', 'Silver', 'Platinum', 'Diamond']],
      ['Gold purity', [...GOLD_PURITIES]],
      ['Silver purity', ['92.5', '999']],
      ['Platinum purity', ['950']],
      ['Product Type', [...PRODUCT_TYPES]],
      ['Status', ['ACTIVE', 'DRAFT', 'INACTIVE']],
      ['Available At', branches.map((b) => b.code)],
      ['Filter attributes', categories.flatMap((c) => attributeSchema(c.attribute_schema).map((a) => `${c.name}: ${a.label}`))],
    ];
    const rows = Math.max(...lists.map(([, v]) => v.length));
    const allowed = xlsx.utils.aoa_to_sheet([lists.map(([h]) => h), ...Array.from({ length: rows }, (_, i) => lists.map(([, v]) => v[i] ?? ''))]);
    allowed['!cols'] = lists.map(([h, v]) => ({ wch: Math.max(h.length, ...v.map((x) => x.length)) + 2 }));

    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, sheet, 'Products');
    xlsx.utils.book_append_sheet(book, help, 'How to fill');
    xlsx.utils.book_append_sheet(book, allowed, 'Allowed values');
    return xlsx.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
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
