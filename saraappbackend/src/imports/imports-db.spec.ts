/**
 * Runs the Excel download, edit and undo against a real, empty PostgreSQL database (all migrations applied):
 *   set TEST_DATABASE_URL to a database whose name contains "test", then run: npx vitest run src/imports/imports-db.spec.ts
 * It writes and deletes data, so it refuses any other database.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { Role, type Prisma } from '@prisma/client';
import AdmZip from 'adm-zip';
import sharp from 'sharp';
import * as xlsx from 'xlsx';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUB_ITEM_COLUMNS } from './product-sheet.util';

const url = process.env.TEST_DATABASE_URL;
type Row = Record<string, string | number>;

describe.skipIf(!url)('product Excel on a real database', () => {
  let app: TestingModule;
  let prisma: import('../prisma/prisma.service').PrismaService;
  let imports: import('./imports.service').ImportsService;
  let products: import('../products/products.service').ProductsService;
  let storage: import('../storage/image-storage.service').ImageStorageService;
  let admin: { userId: string; role: Role };
  let manager: { userId: string; role: Role };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    if (!/test/i.test(new URL(url!).pathname)) throw new Error('TEST_DATABASE_URL must name a test database');
    process.env.DATABASE_URL = url;
    process.env.SEARCH_WORKER = 'off';
    process.env.PRICING_WORKER = 'off';
    process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-1234';
    process.env.JWT_REFRESH_SECRET ??= 'test-refresh-test-refresh-test-refresh-12';
    const { AppModule } = await import('../app.module');
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = app.get((await import('../prisma/prisma.service')).PrismaService);
    imports = app.get((await import('./imports.service')).ImportsService, { strict: false });
    products = app.get((await import('../products/products.service')).ProductsService, { strict: false });
    storage = app.get((await import('../storage/image-storage.service')).ImageStorageService, { strict: false });
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(`TRUNCATE "User","Branch","Category","Collection","Product","MetalRate","AuditLog","Customer","BillingConfig","SearchOutbox" CASCADE`);
    const user = (name: string, role: Role) => prisma.user.create({ data: { name, email: `${name}@test.local`, password_hash: 'x', mobile: name, role } });
    admin = { userId: (await user('admin', Role.ADMIN)).id, role: Role.ADMIN };
    manager = { userId: (await user('pm', Role.PRODUCT_MANAGER)).id, role: Role.PRODUCT_MANAGER };
    for (const [material, purity, rate, unit] of [['GOLD', '22K', 120000, '10GM'], ['GOLD', '18K', 100000, '10GM'], ['SILVER', '92.5', 150000, 'KG'], ['DIAMOND', 'STANDARD', 80000, 'CT'], ['DIAMOND', 'VS-GH', 60000, 'CT']] as const) {
      await prisma.metalRate.create({ data: { material, purity, rate, unit, created_by: admin.userId } });
    }
    const b1 = await prisma.branch.create({ data: { code: 'GOLD', name: 'Gold Section', city: 'V' } });
    await prisma.branch.create({ data: { code: 'WAG', name: 'Waghodia', city: 'V' } });
    const rings = await prisma.category.create({ data: { name: 'Rings', slug: 'rings', attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] } });
    const bands = await prisma.category.create({ data: { name: 'Bands', slug: 'bands', parent_id: rings.id } });
    const bridal = await prisma.collection.create({ data: { name: 'Bridal', slug: 'bridal' } });
    const metal = { component_type: 'METAL' as const, material: 'GOLD', purity: '22K', weight: 5, weight_unit: 'GM' };
    const make = async (sku: string, data: Partial<Prisma.ProductUncheckedCreateInput>) => {
      ids[sku] = (await prisma.product.create({ data: { sku, name: `Item ${sku}`, slug: sku.toLowerCase().replace(/[^a-z0-9]+/g, '-'), ...data } as Prisma.ProductUncheckedCreateInput })).id;
    };
    await make('0012', {
      name: 'Gold Ring', category_id: bands.id, collection_id: bridal.id, brand: 'SARA', keywords: ['daily', 'floral'], description: 'One\nTwo & "three"', gross_weight: 5.2, net_weight: 5,
      components: { create: [metal, { component_type: 'MAKING', percentage_charge: 10, metadata: { source: 'PRICE_SETUP', batch_id: 'b' } }] },
      branches: { create: [{ branch_id: b1.id, stock_quantity: 7 }] }, images: { create: [{ image_url: '/uploads/a.jpg', is_primary: true }] },
    });
    await make('GBG-1&GBG-2', { name: 'Bangles', description: 'made of 22 Karat gold', metadata: { Item: 'BANGLE', 'Net Wt': 12.5, 'Gross Wt': 12, 'Cntr Name': 'DBG-1', 'Labour Rate': 900 } });
    await make('D/1', {
      name: 'Diamond Ring', category_id: rings.id, attributes: { ring_size: '12' }, net_weight: 3, metadata: { Metal: 'GOLD, DIAMOND', Purity: '18K', 'Diamond Weight (ct)': 0.5 },
      components: { create: [{ ...metal, purity: '18K', weight: 3 }, { component_type: 'DIAMOND', purity: 'VS-GH', weight: 0.5, weight_unit: 'CT' }, { component_type: 'STONE', fixed_charge: 1500 }, { component_type: 'MAKING', per_gram_charge: 850 }] },
    });
    await make('S-1', { name: '=SUM(1)', product_type: 'ACCESSORY', status: 'DRAFT', metadata: { 'Cntr Name': 'SILVER - 1' }, description: 'x'.repeat(40_000) });
    await make('GONE', { name: 'Deleted', is_deleted: true, description: 'old text', brand: 'OLD' });
  });

  const SKU = 'Tag No / SKU';
  const readBook = (buffer: Buffer) => {
    const book = xlsx.read(buffer);
    const lines = (sheet: string) => xlsx.utils.sheet_to_json<Row>(book.Sheets[sheet], { defval: '' });
    return { products: lines('Products'), subItems: lines('Sub-items') };
  };
  /** An Excel with the sheet Products and, when given, the sheet Sub-items */
  const toFile = (rows: Row[], name = 'edit.xlsx', subItems?: Row[]) => {
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet(rows), 'Products');
    if (subItems) xlsx.utils.book_append_sheet(book, xlsx.utils.json_to_sheet(subItems, { header: SUB_ITEM_COLUMNS.map((c) => c.header) }), 'Sub-items');
    return { originalname: name, buffer: xlsx.write(book, { type: 'buffer', bookType: 'xlsx' }) } as Express.Multer.File;
  };
  const download = async () => readBook(await imports.exportAll());
  /** Downloads, changes the lines by Tag No, adds lines, and checks the file. */
  const prepare = async (changes: Record<string, Row>, extra: Row[] = [], role: Role = Role.ADMIN) => {
    const { products: rows, subItems } = await download();
    const file = toFile([...rows.map((r) => ({ ...r, ...changes[r[SKU] as string] })), ...extra], 'edit.xlsx', subItems);
    return { file, preview: await imports.previewEdit(file, role) };
  };
  /** A new line with what a new product needs */
  const newLine = (sku: string, name: string, extra: Row = {}): Row => ({ [SKU]: sku, 'Name on website': name, Metal: 'Gold', Purity: '22K', 'Gross Wt': 2, ...extra });
  const all = (preview: Awaited<ReturnType<typeof imports.previewEdit>>) => {
    const of = (action: string) => preview.rows.filter((r) => r.action === action).map((r) => r.row);
    return { replace: of('update'), add: of('create'), remove: of('delete') };
  };
  /** Every product with all its details, without the time of the last change. */
  const everything = async () =>
    JSON.parse(
      JSON.stringify(
        await prisma.product.findMany({
          orderBy: { id: 'asc' },
          include: { components: { orderBy: { id: 'asc' } }, branches: { orderBy: { branch_id: 'asc' } }, images: { orderBy: { id: 'asc' } } },
        }),
      ),
      (key, value) => (key === 'updated_at' ? undefined : value),
    );
  const bySku = (sku: string) => prisma.product.findFirstOrThrow({ where: { sku }, include: { components: { orderBy: { component_type: 'asc' } }, branches: true, images: true } });

  it('downloads every visible product, and uploading it unchanged changes nothing', async () => {
    const { products: rows, subItems } = await download();
    expect(rows.map((r) => r[SKU])).toEqual(['0012', 'D/1', 'GBG-1&GBG-2', 'S-1']);
    expect(rows[0]).toMatchObject({
      Category: 'Rings', Subcategory: 'Bands', Collection: 'Bridal', Metal: 'Gold', Purity: '22K', 'Gross Wt': 5.2, 'Less Wt': 0.2, 'Net Wt': 5,
      'Labour Rate Type': '% of Amount', Labour: 10, Store: 'GOLD', 'Rate / g': 12000, 'Labour Amt': 6000, 'Total + GST': 67980, 'Website Photos': '/uploads/a.jpg',
    });
    expect(rows[1]).toMatchObject({ 'Labour Rate Type': 'Per gram', Labour: 850, 'Gross Wt': 3, 'Net Wt': 3, 'Attribute: Ring size': '12' });
    // The ERP columns say Net Wt 12.5 above Gross Wt 12: the gross weight is left out
    expect(rows[2]).toMatchObject({ Item: 'BANGLE', 'Counter Name': 'DBG-1', 'Gross Wt': 12.5, 'Net Wt': 12.5, 'Total + GST': 'On request' });
    expect(rows[3]).toMatchObject({ 'Name on website': '=SUM(1)', Description: '', 'Gross Wt': '', 'Net Wt': '' }); // too long for a cell
    expect(subItems.map((l) => [l[SKU], l['Item Name']]).sort()).toEqual([['0012', 'LESS WT'], ['D/1', 'DIAMOND'], ['D/1', 'STONE']]);
    const before = await everything();
    const { preview } = await prepare({});
    expect(preview.summary).toEqual({ rows: 4, create: 0, update: 0, unchanged: 4, delete: 0, invalid: 0 });
    expect(await everything()).toEqual(before);
  });

  it('saves only the chosen rows, and undo brings everything back exactly', async () => {
    const before = await everything();
    const { file, preview } = await prepare(
      {
        '0012': { 'Name on website': 'Gold Band', 'Gross Wt': 4.2, Store: 'GOLD, WAG', Brand: 'CLEAR', [SKU]: '0013' },
        'GBG-1&GBG-2': { 'Gross Wt': 13, Purity: '22K', Metal: 'Gold', Labour: 8, Category: 'Rings' },
        'D/1': { 'Name on website': 'Not chosen' },
        'S-1': { Action: 'DELETE' },
      },
      [newLine('NEW-1', 'New Ring', { Category: 'Rings', 'Gross Wt': 3 }), newLine('NEW-2', 'Other'), newLine('GONE', 'Back again')],
    );
    expect(preview.summary).toEqual({ rows: 7, create: 3, update: 3, unchanged: 0, delete: 1, invalid: 0 });
    expect(preview.rows[0].changes.map((c) => c.label)).toEqual(['Tag No / SKU', 'Name on website', 'Brand', 'Store', 'Gross Wt']);
    const row = (sku: string) => preview.rows.find((r) => r.sku === sku)!.row;
    const result = await imports.processEdit(file, admin, preview.check, { replace: [row('0012'), row('GBG-1&GBG-2')], add: [row('NEW-1'), row('GONE')], remove: [row('S-1')] });
    expect(result).toMatchObject({ replaced: 2, added: 2, deleted: 1, kept: 1, products_before: 4, products_now: 5 });

    const ring = await bySku('0013');
    expect(ring).toMatchObject({ id: ids['0012'], name: 'Gold Band', slug: '0012', brand: null, gross_weight: 4.2, net_weight: 4, description: 'One\nTwo & "three"' });
    // Written again as the item table shows it: 10% labour on the metal line, the 0.2 g LESS WT as a sub-item
    expect(ring.components).toMatchObject([{ component_type: 'METAL', weight: 4, labour_type: 'PERCENT', percentage_charge: 10 }, { component_type: 'OTHER', weight: 0.2 }]);
    expect(ring.branches.map((b) => b.stock_quantity).sort()).toEqual([1, 7]); // the old stock number stays
    expect(ring.images).toHaveLength(1);
    expect((await products.findOne(ids['0012']) as { price?: number }).price).toBe(54384);
    const bangles = await bySku('GBG-1&GBG-2');
    expect(bangles).toMatchObject({ gross_weight: 13, net_weight: 13, metadata: { 'Labour Rate': 900, 'Net Wt': 12.5 } });
    expect(bangles.components).toMatchObject([{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 13, labour_type: 'PERCENT', percentage_charge: 8 }]);
    expect(await bySku('D/1')).toMatchObject({ name: 'Diamond Ring' });
    expect(await bySku('S-1')).toMatchObject({ is_deleted: true, name: '=SUM(1)' });
    expect(await bySku('GONE')).toMatchObject({ id: ids.GONE, is_deleted: false, name: 'Back again', description: null, brand: null });
    expect(await prisma.product.count({ where: { sku: 'NEW-2' } })).toBe(0);

    const last = (await imports.lastImport())!;
    expect(last).toMatchObject({ added: 1, replaced: 2, deleted: 1, can_undo: true });
    expect(await imports.undo(last.id, admin, false)).toMatchObject({ removed: 1, restored: 4 });
    expect(await everything()).toEqual(before);
    expect(await imports.lastImport()).toMatchObject({ can_undo: false });
    await expect(imports.undo(last.id, admin, false)).rejects.toThrow('already undone');
  });

  it('saves nothing when a product, the file or a choice is not what was checked', async () => {
    const { file, preview } = await prepare({ '0012': { 'Name on website': 'X' } });
    await expect(imports.processEdit(file, admin, preview.check, { replace: [99], add: [], remove: [] })).rejects.toThrow('check the file again');
    await expect(imports.processEdit(file, admin, preview.check, { replace: [], add: [], remove: [] })).rejects.toThrow('at least one');
    await prisma.product.update({ where: { id: ids['0012'] }, data: { brand: 'CHANGED' } });
    await expect(imports.processEdit(file, admin, preview.check, all(preview))).rejects.toThrow('check the file again');
    expect(await bySku('0012')).toMatchObject({ name: 'Gold Ring', brand: 'CHANGED' });
    const again = await imports.previewEdit(file, Role.ADMIN);
    expect(again.rows[0]).toMatchObject({ stale: true }); // and now it warns
    expect(again.rows[0].changes.map((c) => c.label)).toEqual(['Name on website', 'Brand']);
  });

  it('two people submitting the same file: one is saved, the other must check again', async () => {
    const { file, preview } = await prepare({ '0012': { 'Name on website': 'X' } });
    const done = await Promise.allSettled([1, 2].map(() => imports.processEdit(file, admin, preview.check, all(preview))));
    expect(done.map((d) => d.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('changes nothing when saving fails in the middle', async () => {
    const before = await everything();
    const { file, preview } = await prepare({ '0012': { 'Name on website': 'X' }, 'D/1': { 'Name on website': 'Y' } }, [newLine('NEW-1', 'New')]);
    const spy = vi.spyOn(prisma, '$transaction').mockImplementationOnce((async (work: (tx: unknown) => Promise<unknown>) => {
      spy.mockRestore();
      return prisma.$transaction(async (tx) => {
        await work(tx);
        throw new Error('connection lost');
      });
    }) as never);
    await expect(imports.processEdit(file, admin, preview.check, all(preview))).rejects.toThrow('no product was changed');
    expect(await everything()).toEqual(before);
    expect(await imports.lastImport()).toBeNull();
  });

  it('lets only an Admin delete, and protects products in use', async () => {
    const asManager = await prepare({ 'S-1': { Action: 'DELETE' } }, [], Role.PRODUCT_MANAGER);
    expect(asManager.preview.rows[0].errors.join()).toContain('Only an Admin');
    // The choice of an Admin sent by a manager is refused too
    const { file, preview } = await prepare({ 'S-1': { Action: 'DELETE' } });
    await expect(imports.processEdit(file, manager, preview.check, all(preview))).rejects.toThrow('check the file again');
    expect(await bySku('S-1')).toMatchObject({ is_deleted: false });
  });

  it('names products changed after the upload before undoing it', async () => {
    const { file, preview } = await prepare({ '0012': { 'Name on website': 'X' } }, [newLine('NEW-1', 'New')]);
    await imports.processEdit(file, admin, preview.check, all(preview));
    const id = (await imports.lastImport())!.id;
    await prisma.product.update({ where: { id: ids['0012'] }, data: { brand: 'LATER' } });
    await expect(imports.undo(id, admin, false)).rejects.toThrow('0012 changed after this upload');
    await imports.undo(id, admin, true);
    expect(await bySku('0012')).toMatchObject({ name: 'Gold Ring', brand: 'SARA' });
  });

  it('adds new products without touching the existing ones, also undoable', async () => {
    const before = await everything();
    const file = toFile([{ SKU: '0012', Name: 'Overwrite?' }, { SKU: 'NEW-1', Name: 'Gold Ring', Metal: 'Gold', Purity: '22K', 'Net Weight (g)': 5 }, { SKU: 'NEW-2', Name: 'Two' }]);
    const preview = await imports.preview(file, 'skip');
    expect(preview).toMatchObject({ to_create: 2, to_skip: 1, products_now: 4 });
    expect(preview.rows[1].warnings.join()).toContain('same item as SKU 0012');
    await imports.processImport(file, manager.userId, { duplicates: 'skip' });
    expect(await prisma.product.count({ where: { is_deleted: false } })).toBe(6);
    expect(await bySku('0012')).toMatchObject({ name: 'Gold Ring' });
    await imports.undo((await imports.lastImport())!.id, admin, false);
    expect(await everything()).toEqual(before);
  });

  it('replaces photos only from a ZIP and only for chosen products', async () => {
    const save = vi.spyOn(storage, 'save').mockImplementation(async (_f, name) => `/uploads/new-${name}`);
    const before = await everything();
    const photo = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'red' } }).jpeg().toBuffer();
    const zip = new AdmZip();
    const { products: lines, subItems } = await download();
    zip.addFile('products.xlsx', toFile(lines.map((r) => (r[SKU] === '0012' ? { ...r, [SKU]: 'R-9' } : r)), 'edit.xlsx', subItems).buffer);
    for (const name of ['R-9_1.jpg', 'R-9_2.jpg', 'D-1.jpg']) zip.addFile(name, photo);
    const file = { originalname: 'edit.zip', buffer: zip.toBuffer() } as Express.Multer.File;
    const preview = await imports.previewEdit(file, Role.ADMIN);
    expect(preview.rows.map((r) => [r.sku, r.changes.at(-1)!.to])).toEqual([['0012', '2 new, replacing the old ones'], ['D/1', '1 new, replacing the old ones']]);
    await imports.processEdit(file, admin, preview.check, { replace: [preview.rows[0].row], add: [], remove: [] });
    expect((await bySku('R-9')).images).toHaveLength(2);
    expect((await bySku('D/1')).images).toHaveLength(0);
    await imports.undo((await imports.lastImport())!.id, admin, false);
    expect(await everything()).toEqual(before);
    save.mockRestore();
  });

  it('handles 5,000 products', async () => {
    await prisma.product.createMany({ data: Array.from({ length: 4990 }, (_, i) => ({ sku: `M-${i}`, name: `Many ${i}`, slug: `m-${i}`, net_weight: 1 + i })) });
    const { products: lines, subItems } = await download();
    const file = toFile(lines.map((r) => (String(r[SKU]).startsWith('M-') ? { ...r, Brand: 'SARA' } : r)), 'edit.xlsx', subItems);
    const preview = await imports.previewEdit(file, Role.ADMIN);
    expect(preview.summary).toMatchObject({ update: 4990, unchanged: 4 });
    await imports.processEdit(file, admin, preview.check, all(preview));
    expect(await prisma.product.count({ where: { brand: 'SARA' } })).toBe(4991);
    await imports.undo((await imports.lastImport())!.id, admin, false);
    expect(await prisma.product.count({ where: { brand: 'SARA' } })).toBe(1);
  }, 300_000);
});
