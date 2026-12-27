import * as xlsx from 'xlsx';
import { describe, expect, it } from 'vitest';
import { planEdit, readEditSheets, type CurrentProduct, type EditRow } from './edit-plan.util';
import type { ImportContext } from './import-plan.util';
import { buildWorkbook, priceCells } from './product-sheet.util';

const ctx: ImportContext = {
  categories: [
    { id: 'bangles', name: 'Bangles', slug: 'bangles', parent_id: null, attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] },
    { id: 'kada', name: 'Kada', slug: 'kada', parent_id: 'bangles' },
    { id: 'rings', name: 'Rings', slug: 'rings', parent_id: null },
  ],
  collections: [{ id: 'bridal', name: 'Bridal', slug: 'bridal' }],
  branches: [{ id: 'b1', code: 'GOLD', name: 'Gold Section' }, { id: 'b2', code: 'WAG', name: 'Waghodia' }],
  existing: new Map(),
  slugs: new Map(),
};

const metal = { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', rate_source: 'GOLD_22K', labour_type: 'PERCENT', percentage_charge: 12 };
const make = (id: string, sku: string, extra: Partial<CurrentProduct> = {}): CurrentProduct => ({
  id, sku, name: `Item ${sku}`, slug: sku.toLowerCase(), description: null, short_description: null, status: 'ACTIVE', is_featured: false, brand: null,
  keywords: [], category_id: null, collection_id: null, product_type: 'JEWELLERY', on_website_app: false, sold_out_display: null, system_photos: [],
  gross_weight: 4.8, net_weight: 4.8, metadata: {}, attributes: null, updated_at: new Date('2026-12-20T10:00:00Z'), components: [metal],
  collection: null, category: null, branches: [], images: [], recommendations: [], jewelleryPieces: [], _count: { invoiceItems: 0, jewelleryPieces: 0 },
  ...extra,
});

const products: CurrentProduct[] = [
  make('p1', 'A-1', {
    name: 'Bangles', category_id: 'kada', category: { slug: 'kada', attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] }, collection_id: 'bridal', collection: { name: 'Bridal' },
    is_featured: true, on_website_app: true, keywords: ['temple'], gross_weight: 5.5, attributes: { ring_size: '12' },
    metadata: { HUID: 'Q717JL', Item: 'BANGLES', 'Tag Gen. Date': '15/11/2025' }, system_photos: ['/uploads/tag.jpg'],
    components: [metal, { component_type: 'STONE', weight: 0.7, weight_unit: 'GM', fixed_charge: 5000, labour_type: 'FIXED', metadata: { label: 'SPRING', less: true, n: 1 } }],
    branches: [{ branch_id: 'b1', availability_status: 'ACTIVE', branch: { code: 'GOLD' } }],
    images: [{ id: 'i1', image_url: '/uploads/w1.jpg', is_primary: true, sort_order: 0 }, { id: 'i2', image_url: '/uploads/w2.jpg', is_primary: false, sort_order: 1 }],
    recommendations: [{ recommended_product: { id: 'p2', sku: 'B-2' } }],
  }),
  // From the ERP: labour on a making line, a nameless other charge and less weight that no sub-item explains
  make('p2', 'B-2', {
    gross_weight: 10, net_weight: 9.5,
    components: [{ ...metal, weight: 9.5, labour_type: null, percentage_charge: 0 }, { component_type: 'MAKING', percentage_charge: 14, fixed_charge: 0 }, { component_type: 'OTHER', fixed_charge: 200 }],
  }),
  make('p3', 'C-3', { components: [metal, { ...metal, material: 'SILVER', purity: '92.5', rate_source: 'SILVER_92.5' }] }),
  make('p4', 'D-4', { jewelleryPieces: [{ id: 'piece' }], _count: { invoiceItems: 0, jewelleryPieces: 1 } }),
];
ctx.existing = new Map(products.map((p) => [p.sku, { id: p.id, category_id: p.category_id }]));
ctx.slugs = new Map(products.map((p) => [p.slug, p.sku]));

const allowed = { categories: [], subcategories: [], collections: [], stores: [] };
const download = (list = products) => buildWorkbook(list, ctx, new Map(), ['Ring size'], allowed, []);

type Grid = unknown[][];
const gridOf = (book: xlsx.WorkBook, sheet: string): Grid => xlsx.utils.sheet_to_json<unknown[]>(book.Sheets[sheet], { header: 1, defval: '' });
const put = (book: xlsx.WorkBook, sheet: string, grid: Grid) => {
  book.Sheets[sheet] = xlsx.utils.aoa_to_sheet(grid);
  return book;
};
/** Changes cells of the line of one Tag No */
const change = (book: xlsx.WorkBook, sku: string, cells: Record<string, string | number>, sheet = 'Products') => {
  const grid = gridOf(book, sheet);
  const headers = grid[0] as string[];
  const line = grid.find((r, i) => i > 0 && r[headers.indexOf('Tag No / SKU')] === sku)!;
  for (const [header, value] of Object.entries(cells)) line[headers.indexOf(header)] = value;
  return put(book, sheet, grid);
};
const plan = (book: xlsx.WorkBook, list = products) => planEdit(readEditSheets(book), ctx, list, { canDelete: true });
const rowOf = (rows: EditRow[], sku: string) => rows.find((r) => r.sku === sku)!;
const labels = (row: EditRow) => row.changes.map((c) => c.label);

describe('readEditSheets', () => {
  it('refuses the old layout', () => {
    const book = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(book, xlsx.utils.aoa_to_sheet([['SKU', 'Name', 'Making Charge %'], ['A-1', 'Ring', 12]]), 'Products');
    expect(readEditSheets(book).oldLayout).toBe(true);
    expect(readEditSheets(download()).oldLayout).toBe(false);
  });

  it('reads both sheets by their headers', () => {
    const file = readEditSheets(download());
    expect(file.products.map((l) => l.values.get('sku'))).toEqual(['A-1', 'B-2', 'C-3', 'D-4']);
    expect(file.subItems?.map((l) => [l.values.get('sku'), l.values.get('name')])).toEqual([['A-1', 'SPRING'], ['B-2', 'OTHER'], ['B-2', 'LESS WT']]);
    expect(file.products[0].row).toBe(2);
  });
});

describe('planEdit', () => {
  it('an unchanged download has no changes', () => {
    const { rows, notes } = plan(download());
    expect(rows.map((r) => [r.sku, r.action, r.errors])).toEqual([['A-1', 'unchanged', []], ['B-2', 'unchanged', []], ['C-3', 'unchanged', []], ['D-4', 'unchanged', []]]);
    expect(notes).toEqual([]);
  });

  it('an unchanged download stays unchanged after it was saved as a file and read back', () => {
    const bytes = xlsx.write(download(), { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
    const { rows } = plan(xlsx.read(bytes, { type: 'buffer' }));
    expect(rows.map((r) => [r.sku, r.action])).toEqual([['A-1', 'unchanged'], ['B-2', 'unchanged'], ['C-3', 'unchanged'], ['D-4', 'unchanged']]);
  });

  it('an unchanged download is also unchanged for labour per gram, diamonds, nameless stones and products without price details', () => {
    const more = [
      make('d1', 'D/1', {
        gross_weight: null, net_weight: 3,
        components: [
          { ...metal, purity: '18K', rate_source: 'GOLD_18K', weight: 3, labour_type: null, percentage_charge: 0 },
          { component_type: 'DIAMOND', purity: 'VS-GH', weight: 0.5, weight_unit: 'CT' },
          { component_type: 'STONE', fixed_charge: 1500 },
          { component_type: 'MAKING', per_gram_charge: 850 },
        ],
      }),
      make('g1', 'GBG-1&GBG-2', { gross_weight: null, net_weight: null, components: [], metadata: { Item: 'BANGLE', 'Net Wt': 12.5, 'Gross Wt': 12, 'Cntr Name': 'DBG-1' } }),
      make('m1', 'M-1', { gross_weight: null, net_weight: 7, components: [] }),
    ];
    const bytes = xlsx.write(download(more), { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    const { rows } = plan(xlsx.read(bytes, { type: 'buffer' }), more);
    expect(rows.map((r) => [r.sku, r.action, r.errors])).toEqual([['D/1', 'unchanged', []], ['GBG-1&GBG-2', 'unchanged', []], ['M-1', 'unchanged', []]]);
  });

  it('lists a changed HUID, labour type and website photo old -> new, and saves them', () => {
    const book = change(download(), 'A-1', { HUID: 'NEW-HUID', 'Labour Rate Type': 'Fixed', Labour: 1500, 'Website Photos': '/uploads/w2.jpg\n/uploads/w1.jpg' });
    const row = rowOf(plan(book).rows, 'A-1');
    expect(row.action).toBe('update');
    expect(labels(row)).toEqual(['HUID', 'Website Photos', 'Labour Rate Type', 'Labour']);
    expect(row.changes.find((c) => c.label === 'Labour Rate Type')).toMatchObject({ from: '% of Amount', to: 'Fixed' });
    expect(row.patch?.metadata).toEqual({ HUID: 'NEW-HUID' });
    expect(row.patch?.images).toEqual(['/uploads/w2.jpg', '/uploads/w1.jpg']);
    expect(row.patch?.components?.[0]).toMatchObject({ component_type: 'METAL', labour_type: 'FIXED', labour_amount: 1500 });
    expect(row.patch?.fields).toEqual({ gross_weight: 5.5, net_weight: 4.8 });
  });

  it('saves status, website listing, sold-out rule, store, brand and category', () => {
    const book = change(download(), 'A-1', {
      Status: 'Draft', 'Show on website / app': 'No', 'When sold out': 'Hide from website and app', Store: 'WAG', Brand: 'SARA', Category: 'Rings', Subcategory: '',
    });
    const row = rowOf(plan(book).rows, 'A-1');
    expect(row.errors).toEqual([]);
    expect(row.patch?.fields).toEqual({ status: 'DRAFT', on_website_app: false, sold_out_display: 'HIDE', brand: 'SARA', category_id: 'rings' });
    expect(row.patch?.branchIds).toEqual(['b2']);
    expect(row.patch?.components).toBeUndefined();
  });

  it('empties a value with CLEAR, and refuses CLEAR where a value is needed', () => {
    const row = rowOf(plan(change(download(), 'A-1', { 'Search Keywords': 'CLEAR', 'Recommended Products': 'CLEAR', Labour: 'CLEAR' })).rows, 'A-1');
    expect(row.patch?.fields.keywords).toEqual([]);
    expect(row.patch?.recommendedIds).toEqual([]);
    expect(row.patch?.components?.[0]).toEqual({ ...metal, percentage_charge: undefined, labour_type: 'PERCENT' });
    expect(rowOf(plan(change(download(), 'A-1', { Purity: 'CLEAR' })).rows, 'A-1').errors).toEqual(['Purity cannot be empty']);
  });

  it('the Sub-items sheet is the complete list of sub-items', () => {
    const row = rowOf(plan(change(download(), 'A-1', { 'Amount ₹': 5500 }, 'Sub-items')).rows, 'A-1');
    expect(row.changes).toEqual([{ key: 'sub_item_1', label: 'Sub-item 1', from: 'Stone · SPRING · less · 0.7 g · ₹5000', to: 'Stone · SPRING · less · 0.7 g · ₹5500' }]);
    expect(row.patch?.components?.[1]).toMatchObject({ component_type: 'STONE', fixed_charge: 5500, metadata: { label: 'SPRING', less: true, n: 1 } });

    const book = download();
    const grid = gridOf(book, 'Sub-items');
    const removed = rowOf(plan(put(book, 'Sub-items', grid.filter((r) => r[0] !== 'A-1'))).rows, 'A-1');
    expect(labels(removed)).toEqual(['Sub-item 1']);
    expect(removed.patch?.fields).toEqual({ gross_weight: 5.5, net_weight: 5.5 });
  });

  it('keeps the sub-items when the file has no Sub-items sheet', () => {
    const book = change(download(), 'A-1', { HUID: 'X1' });
    delete book.Sheets['Sub-items'];
    book.SheetNames = book.SheetNames.filter((n) => n !== 'Sub-items');
    const row = rowOf(plan(book).rows, 'A-1');
    expect(labels(row)).toEqual(['HUID']);
    expect(row.patch?.components).toBeUndefined();
  });

  it('notes sub-item lines whose product is not on the Products sheet', () => {
    const book = download();
    put(book, 'Products', gridOf(book, 'Products').filter((r) => r[1] !== 'B-2'));
    expect(plan(book).notes).toEqual(['Sub-items sheet: the lines of B-2 are not used, because B-2 is not on the Products sheet.']);
  });

  it('a tagged product can change its labour but not its metal, purity, gross weight or sub-item weights', () => {
    expect(rowOf(plan(change(download(), 'D-4', { Labour: 10 })).rows, 'D-4').action).toBe('update');
    expect(rowOf(plan(change(download(), 'D-4', { 'Gross Wt': 6 })).rows, 'D-4').errors).toEqual([
      'This product has a tagged piece. Change its metal, purity or weights in the Barcode Department',
    ]);
  });

  it('an unfit product cannot change its item columns', () => {
    const row = rowOf(plan(change(download(), 'C-3', { Labour: 10 })).rows, 'C-3');
    expect(row.errors[0]).toMatch(/cannot show \(it has 2 metal lines\)\. Change them on the Edit Product screen/);
    expect(rowOf(plan(change(download(), 'C-3', { HUID: 'OK' })).rows, 'C-3').action).toBe('update');
  });

  it('a new line becomes a new product with its sub-items, photos and recommended products', () => {
    const book = download();
    const grid = gridOf(book, 'Products');
    const headers = grid[0] as string[];
    const line = headers.map(() => '' as unknown);
    const set = (h: string, v: unknown) => (line[headers.indexOf(h)] = v);
    set('Tag No / SKU', 'NEW-1');
    set('Item', 'RING');
    set('Metal', 'Gold');
    set('Purity', '22K');
    set('Gross Wt', 3);
    set('Labour', 10);
    set('Website Photos', '/uploads/n1.jpg');
    set('Recommended Products', 'A-1');
    set('Store', 'GOLD');
    put(book, 'Products', [...grid, line]);
    put(book, 'Sub-items', [...gridOf(book, 'Sub-items'), ['NEW-1', 1, 'Stone', 'RUBY', '', 'Yes', 0.2, 'g', 800, '', '']]);
    const row = rowOf(plan(book).rows, 'NEW-1');
    expect([row.action, row.errors]).toEqual(['create', []]);
    expect(row.product?.fields).toMatchObject({ name: 'RING', gross_weight: 3, net_weight: 2.8, status: 'ACTIVE', on_website_app: false });
    expect(row.product?.metadata).toEqual({ Item: 'RING' });
    expect(row.product?.components?.map((c) => c.component_type)).toEqual(['METAL', 'STONE']);
    expect([row.product?.images, row.product?.recommendedIds, row.product?.branchIds]).toEqual([['/uploads/n1.jpg'], ['p1'], ['b1']]);
  });

  it('a new line needs what Add Multiple Products needs', () => {
    const book = download();
    const grid = gridOf(book, 'Products');
    const line = (grid[0] as string[]).map((h) => (h === 'Tag No / SKU' ? 'NEW-2' : ''));
    expect(rowOf(plan(put(book, 'Products', [...grid, line])).rows, 'NEW-2').errors).toEqual(['Item or Name on website is missing', 'Purity is missing', 'Gross weight is missing']);
  });

  it('recommended Tag Nos must be in the CMS', () => {
    expect(rowOf(plan(change(download(), 'A-1', { 'Recommended Products': 'B-2, NOPE-1' })).rows, 'A-1').errors).toEqual(['Recommended Products: NOPE-1 is not in the CMS']);
  });

  it('photo links must start with https:// or /uploads/', () => {
    expect(rowOf(plan(change(download(), 'A-1', { 'System Photos': 'C:\\photos\\a.jpg' })).rows, 'A-1').errors).toEqual([
      "System Photos: 'C:\\photos\\a.jpg' must start with https:// or /uploads/",
    ]);
  });

  it('the homepage allows 6', () => {
    const many = [...products, ...['E', 'F', 'G', 'H', 'I'].map((s, i) => make(`f${i}`, `${s}-9`, { is_featured: true }))];
    const row = rowOf(plan(change(download(many), 'B-2', { 'Feature on homepage': 'Yes' }), many).rows, 'B-2');
    expect([row.action, row.errors]).toEqual(['error', ['The homepage can feature only 6 products']]);
    const swap = plan(change(change(download(many), 'B-2', { 'Feature on homepage': 'Yes' }), 'A-1', { 'Feature on homepage': 'No' }), many).rows;
    expect(rowOf(swap, 'B-2').action).toBe('update');
  });

  it('deletes with DELETE in Action, as before', () => {
    expect(rowOf(plan(change(download(), 'B-2', { Action: 'DELETE' })).rows, 'B-2').action).toBe('delete');
  });

  it('warns when the product changed after the download', () => {
    const later = products.map((p) => (p.id === 'p1' ? { ...p, updated_at: new Date('2026-12-21T10:00:00Z') } : p));
    const row = rowOf(plan(change(download(), 'A-1', { HUID: 'X2' }), later).rows, 'A-1');
    expect([row.stale, row.warnings]).toEqual([true, ['This product was changed in the CMS after you downloaded the Excel. Replacing may bring back old values']]);
  });
});

describe('Fixed price', () => {
  // A silver bowl sold at a set price of ₹1,030 including GST
  const fixedMetal = { component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 25, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: 1030 };
  const bowl = make('f1', 'F-1', { gross_weight: 25, net_weight: 25, components: [fixedMetal] });
  const unpriced = make('f2', 'F-2', { gross_weight: 0, net_weight: 0, components: [{ ...fixedMetal, weight: 0, fixed_charge: null }] });
  const list = [...products, bowl, unpriced];
  const breakup = { gold: 1000, making: 0, stone: 0, other: 0, diamond: 0, subtotal: 1000, discount: 0, gst: 30 };
  const prices = new Map([['f1', priceCells({ price: 1030, metal_rate: null, price_breakup: breakup })], ['f2', priceCells({ price: 0, rate_missing: 'The fixed price is not set, so there is no price.', price_breakup: { ...breakup, subtotal: 0, gst: 0 } })]]);
  const fixedDownload = () => buildWorkbook(list, ctx, prices, ['Ring size'], allowed, []);
  const fixedPlan = (book: xlsx.WorkBook) => planEdit(readEditSheets(book), ctx, list, { canDelete: true });

  it('a new line with Purity Fixed and Total + GST becomes a Fixed product, without Gross Wt', () => {
    const book = fixedDownload();
    const grid = gridOf(book, 'Products');
    const headers = grid[0] as string[];
    const line = headers.map(() => '' as unknown);
    const set = (h: string, v: unknown) => (line[headers.indexOf(h)] = v);
    set('Tag No / SKU', 'NEW-F');
    set('Item', 'BOWL');
    set('Metal', 'Silver');
    set('Purity', 'Fixed');
    set('Total + GST', 1030);
    put(book, 'Products', [...grid, line]);
    const row = rowOf(fixedPlan(book).rows, 'NEW-F');
    expect([row.action, row.errors]).toEqual(['create', []]);
    expect(row.product?.fields).toMatchObject({ gross_weight: 0, net_weight: 0 });
    expect(row.product?.components).toEqual([{ component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 0, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: 1030 }]);
  });

  it('a new Fixed line with a less sub-item but no Gross Wt saves weight 0, never below', () => {
    const book = fixedDownload();
    const grid = gridOf(book, 'Products');
    const headers = grid[0] as string[];
    const line = headers.map(() => '' as unknown);
    for (const [h, v] of [['Tag No / SKU', 'NEW-G'], ['Item', 'PLATE'], ['Metal', 'Silver'], ['Purity', 'Fixed'], ['Total + GST', 2060]] as const) line[headers.indexOf(h)] = v;
    put(book, 'Products', [...grid, line]);
    put(book, 'Sub-items', [...gridOf(book, 'Sub-items'), ['NEW-G', 1, 'Stone', 'RUBY', '', 'Yes', 0.2, 'g', '', '', '']]);
    const row = rowOf(fixedPlan(book).rows, 'NEW-G');
    expect([row.action, row.errors]).toEqual(['create', []]);
    expect(row.product?.fields).toMatchObject({ gross_weight: 0, net_weight: 0 });
  });

  it('an unchanged download of Fixed products is unchanged, also after it was saved as a file', () => {
    const bytes = xlsx.write(fixedDownload(), { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
    const { rows } = fixedPlan(xlsx.read(bytes, { type: 'buffer' }));
    expect([rowOf(rows, 'F-1'), rowOf(rows, 'F-2')].map((r) => [r.sku, r.action, r.errors])).toEqual([['F-1', 'unchanged', []], ['F-2', 'unchanged', []]]);
  });

  it('a new Total + GST changes the fixed price, also for a tagged product', () => {
    const row = rowOf(fixedPlan(change(fixedDownload(), 'F-1', { 'Total + GST': '₹1,050' })).rows, 'F-1');
    expect([row.action, row.errors]).toEqual(['update', []]);
    expect(row.changes).toEqual([{ key: 'total', label: 'Total + GST', from: '1030', to: '1050' }]);
    expect(row.patch?.components).toEqual([{ ...fixedMetal, fixed_charge: 1050 }]);

    const tagged = list.map((p) => (p.id === 'f1' ? { ...p, jewelleryPieces: [{ id: 'piece' }] } : p));
    const again = planEdit(readEditSheets(change(fixedDownload(), 'F-1', { 'Total + GST': 1050 })), ctx, tagged, { canDelete: true });
    expect([rowOf(again.rows, 'F-1').action, rowOf(again.rows, 'F-1').errors]).toEqual(['update', []]);
  });

  it('On request in Total + GST keeps the price', () => {
    const { rows } = fixedPlan(change(fixedDownload(), 'F-1', { 'Total + GST': 'On request' }));
    expect([rowOf(rows, 'F-1').action, rowOf(rows, 'F-1').errors]).toEqual(['unchanged', []]);
  });

  it('Total + GST of a 22K product is still ignored', () => {
    const { rows } = fixedPlan(change(fixedDownload(), 'C-3', { 'Total + GST': 99999 }));
    expect(rowOf(rows, 'C-3').action).toBe('unchanged');
  });

  it('a product made Fixed takes Total + GST as its price, and needs one', () => {
    const made = rowOf(fixedPlan(change(fixedDownload(), 'A-1', { Purity: 'Fixed', 'Total + GST': 54000 })).rows, 'A-1');
    expect([made.action, made.errors]).toEqual(['update', []]);
    expect(made.changes.map((c) => [c.label, c.from, c.to])).toEqual([['Purity', '22K', 'Fixed'], ['Total + GST', '', '54000']]);
    expect(made.patch?.components?.[0]).toMatchObject({ purity: 'FIXED', rate_source: 'GOLD_FIXED', fixed_charge: 54000 });

    const missing = rowOf(fixedPlan(change(fixedDownload(), 'A-1', { Purity: 'Fixed' })).rows, 'A-1');
    expect(missing.errors).toEqual(['Enter the price including GST']);
  });

  it('refuses a purity that is not one of the metal and names Fixed among the choices', () => {
    const row = rowOf(fixedPlan(change(fixedDownload(), 'A-1', { Purity: '916' })).rows, 'A-1');
    expect(row.errors).toEqual(["Purity '916' is not valid for gold (use 24K, 22K, 20K, 18K, 14K, 9K, Fixed)"]);
  });
});

describe('tag details of System details', () => {
  const diamond = { component_type: 'DIAMOND', material: 'DIAMOND', weight: 0.55, weight_unit: 'CT', metadata: { label: 'DIAMOND', less: true, n: 1 } };
  const erp = { 'Di. Wt': '3.99', 'Labour Rate': 850 };
  const list = [
    make('t1', 'T-1', { metadata: { Item: 'RING', 'Vch No': '1204', 'Vch Date': '05/04/2026', Pcs: 2, MRP: '1,50,000', 'Tag Gen. Date': '15/11/2025' } }),
    make('t2', 'T-2', { gross_weight: 4.91, metadata: { 'Tag Di. Wt': '0.5' }, components: [metal, diamond] }),
    make('t3', 'T-3', { metadata: { ...erp, Pcs: 1 } }),
  ];
  const breakup = { gold: 54624, diamond: 45500, making: 6555, stone: 0, other: 0, subtotal: 106679, discount: 0, gst: 3200, total: 109879 };
  const prices = new Map(list.map((p) => [p.id, priceCells({ price: 109879, metal_rate: 11380, price_breakup: breakup })]));
  const sheet = () => buildWorkbook(list, ctx, prices, [], allowed, []);
  const own = { ...ctx, existing: new Map(list.map((p) => [p.sku, { id: p.id, category_id: null }])) };
  const check = (book: xlsx.WorkBook, sku: string) => rowOf(planEdit(readEditSheets(book), own, list, { canDelete: true }).rows, sku);

  it('an unchanged download has no changes', () => {
    expect(['T-1', 'T-2', 'T-3'].map((sku) => [check(sheet(), sku).action, check(sheet(), sku).errors])).toEqual([['unchanged', []], ['unchanged', []], ['unchanged', []]]);
  });

  it('saves the filled-in columns: numbers without commas, days as dates', () => {
    const row = check(change(sheet(), 'T-1', { 'Vch No': 'V/77', 'Vch Date': '06-04-2026', 'Center Name': 'MAIN', Pcs: 3, 'Labour Rate': '₹ 1,250', 'Di. Wt': 0.75, 'Di. Amt': '45,500', 'Cost MRP': 125000 }), 'T-1');
    expect(labels(row)).toEqual(['Vch No', 'Vch Date', 'Center Name', 'Pcs', 'Labour Rate', 'Di. Amt', 'Di. Wt', 'Cost MRP']);
    expect(row.patch).toMatchObject({
      metadata: { 'Vch No': 'V/77', 'Vch Date': '2026-04-06', 'Center Name': 'MAIN', Pcs: '3', 'Tag Labour Rate': '1250', 'Tag Di. Wt': '0.75', 'Di. Amt': '45500', 'Cost MRP': '125000' },
      removeMetadata: [],
      fields: {},
    });
    // Information only: the price details stay as they are
    expect(row.patch?.components).toBeUndefined();
  });

  it('refuses words in a number column', () => {
    const row = check(change(sheet(), 'T-1', { Pcs: 'two', MRP: -5 }), 'T-1');
    expect([row.action, row.errors]).toEqual(['error', ['Pcs must be a number', 'MRP must be a number']]);
  });

  it('CLEAR empties a detail, also one that came with the first ERP import', () => {
    const row = check(change(sheet(), 'T-3', { Pcs: 'CLEAR', 'Di. Wt': 'CLEAR' }), 'T-3');
    expect(row.patch).toMatchObject({ metadata: { 'Tag Di. Wt': '' }, removeMetadata: ['Pcs'] });
  });

  it('never takes calculated amounts, so another Live Rate is not a change', () => {
    const book = change(sheet(), 'T-2', { 'Di. Wt': 0.9, 'Di. Amt': 99999, 'Metal Amt': 1, 'Oth. Item Wt': 1, 'Oth. Item Amt': 1 });
    expect(check(book, 'T-2').action).toBe('unchanged');
  });

  it('reads an older Excel: Tag Date instead of Tag Gen. Date and without the new columns', () => {
    const grid = gridOf(sheet(), 'Products');
    const added = ['Vch No', 'Vch Date', 'Center Name', 'Pcs', 'Labour Rate', 'Oth Gold Wt', 'Di. Pcs', 'Di. Amt', 'Di. Wt', 'Oth. Item Wt', 'Cost MRP', 'MRP', 'Metal Amt', 'Oth. Item Amt'];
    const keep = (grid[0] as string[]).map((h, i) => (added.includes(h) ? -1 : i)).filter((i) => i >= 0);
    const old = () => put(sheet(), 'Products', grid.map((r, n) => keep.map((i) => (n === 0 && r[i] === 'Tag Gen. Date' ? 'Tag Date' : r[i]))));
    expect(readEditSheets(old()).unknown).toEqual([]);
    expect(check(old(), 'T-1').action).toBe('unchanged');
    expect(check(change(old(), 'T-1', { 'Tag Date': '16-11-2025' }), 'T-1').patch?.metadata).toEqual({ 'Tag Gen. Date': '2025-11-16' });
  });

  it('adds a new product with its tag details; Di. Wt comes from its Diamond sub-item when it has one', () => {
    const added = (sku: string, withDiamond: boolean) => {
      const grid = gridOf(sheet(), 'Products');
      const headers = grid[0] as string[];
      const cells: Record<string, string | number> = { 'Tag No / SKU': sku, Item: 'RING', Metal: 'Gold', Purity: '18K', 'Gross Wt': 5, 'Vch No': 88, Pcs: 1, 'Di. Wt': 0.4, 'Di. Amt': 1000 };
      const book = put(sheet(), 'Products', [...grid, headers.map((h) => cells[h] ?? '')]);
      if (withDiamond) put(book, 'Sub-items', [...gridOf(book, 'Sub-items'), [sku, 1, 'Diamond', '', '', 'Yes', 0.4, 'ct', '', '', '']]);
      return check(book, sku);
    };
    expect(added('N-1', false).product?.metadata).toEqual({ Item: 'RING', 'Vch No': '88', Pcs: '1', 'Tag Di. Wt': '0.4', 'Di. Amt': '1000' });
    expect(added('N-2', true).product?.metadata).toEqual({ Item: 'RING', 'Vch No': '88', Pcs: '1' });
  });
});
