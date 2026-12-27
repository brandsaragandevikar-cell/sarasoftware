import * as xlsx from 'xlsx';
import { describe, expect, it } from 'vitest';
import { LESS_WT } from '../products/item-row';
import { PRODUCT_COLUMNS, buildWorkbook, priceCells, productCells, subItemLines, type SheetProduct } from './product-sheet.util';

const ctx = {
  categories: [
    { id: 'bangles', name: 'Bangles', slug: 'bangles', parent_id: null, attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] },
    { id: 'kada', name: 'Kada', slug: 'kada', parent_id: 'bangles' },
  ],
};

const product = (extra: Partial<SheetProduct> = {}): SheetProduct => ({
  id: 'p1',
  sku: 'GBG-8829&GBG-8830',
  name: 'Bangles',
  slug: 'bangles-gbg-8829',
  description: null,
  short_description: 'Elegant bangles',
  status: 'ACTIVE',
  is_featured: true,
  brand: null,
  keywords: ['temple', 'kangan'],
  category_id: 'kada',
  collection_id: 'c1',
  collection: { name: 'Bridal' },
  category: { slug: 'kada', attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] },
  product_type: 'JEWELLERY',
  on_website_app: true,
  sold_out_display: 'SHOW_UNAVAILABLE',
  system_photos: ['/uploads/tag.jpg'],
  gross_weight: 5.5,
  net_weight: 4.8,
  metadata: { HUID: 'Q717JL', Item: 'BANGLES', Size: 0, 'Cntr Name': 'DBG-1', 'Tag Gen. Date': '15/11/2025' },
  attributes: { ring_size: '12' },
  updated_at: new Date('2026-12-20T10:00:00Z'),
  components: [
    { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', rate_source: 'GOLD_22K', labour_type: 'PERCENT', percentage_charge: 12 },
    { component_type: 'STONE', weight: 0.7, weight_unit: 'GM', fixed_charge: 5000, labour_type: 'FIXED', metadata: { label: 'SPRING', less: true, n: 1 } },
  ],
  branches: [
    { branch_id: 'b2', availability_status: 'ACTIVE', branch: { code: 'WAG' } },
    { branch_id: 'b1', availability_status: 'ACTIVE', branch: { code: 'GOLD' } },
  ],
  images: [
    { id: 'i2', image_url: '/uploads/w2.jpg', is_primary: false, sort_order: 1 },
    { id: 'i1', image_url: '/uploads/w1.jpg', is_primary: true, sort_order: 0 },
  ],
  recommendations: [{ recommended_product: { id: 'p7', sku: 'GER-7' } }],
  jewelleryPieces: [],
  ...extra,
});

describe('productCells', () => {
  it("writes the screen's values", () => {
    const cells = productCells(product(), ctx);
    const pick = (...keys: string[]) => keys.map((k) => cells.get(k));
    expect(pick('sku', 'huid', 'item', 'size', 'metal', 'purity', 'gross', 'less', 'net', 'labour_type', 'labour')).toEqual([
      'GBG-8829&GBG-8830', 'Q717JL', 'BANGLES', '0', 'Gold', '22K', '5.5', '0.7', '4.8', '% of Amount', '12',
    ]);
    expect(pick('name', 'counter', 'tag_date', 'product_type', 'category', 'subcategory', 'collection', 'stores', 'status')).toEqual([
      'Bangles', 'DBG-1', '2025-11-15', 'Jewellery', 'Bangles', 'Kada', 'Bridal', 'GOLD, WAG', 'Active',
    ]);
    expect(pick('on_website_app', 'sold_out_display', 'keywords', 'is_featured', 'recommended', 'system_photos', 'website_photos', 'attribute:Ring size')).toEqual([
      'Yes', 'Show as unavailable', 'temple, kangan', 'Yes', 'GER-7', '/uploads/tag.jpg', '/uploads/w1.jpg\n/uploads/w2.jpg', '12',
    ]);
  });

  it('uses the weights of the ERP columns for a product without its own, and leaves weights empty when none are known', () => {
    const erp = productCells(product({ components: [], gross_weight: null, net_weight: null, metadata: { 'Gross Wt': 5.5, 'Net Wt': 4.8, Metal: 'Gold', Purity: '22K' } }), ctx);
    expect([erp.get('gross'), erp.get('less'), erp.get('net')]).toEqual(['5.5', '0.7', '4.8']);
    const none = productCells(product({ components: [], gross_weight: null, net_weight: null, metadata: {} }), ctx);
    expect([none.get('gross'), none.get('less'), none.get('net')]).toEqual(['', '', '']);
  });

  it('shows the saved weights of price details the table cannot show', () => {
    const cells = productCells(product({ gross_weight: 4.5 }), ctx);
    expect([cells.get('less'), cells.get('net')]).toEqual(['0', '4.8']);
  });
});

describe('subItemLines', () => {
  it('lists named stones and LESS WT, each with its Product ID', () => {
    const lines = subItemLines(
      product({ components: [product().components[0], { component_type: 'STONE', fixed_charge: 900 }], gross_weight: 5.5, net_weight: 4.8 }),
    );
    expect(lines.map((l) => [l.get('sku'), l.get('no'), l.get('type'), l.get('name'), l.get('less'), l.get('weight'), l.get('unit'), l.get('amount'), l.get('product_id')])).toEqual([
      ['GBG-8829&GBG-8830', '1', 'Stone', 'STONE', 'No', '', 'g', '900', 'p1'],
      ['GBG-8829&GBG-8830', '2', 'Other', LESS_WT, 'Yes', '0.7', 'g', '', 'p1'],
    ]);
  });
});

describe('priceCells', () => {
  it('writes the price parts, or On request without a price', () => {
    const breakup = { gold: 54624, diamond: 0, making: 6555, stone: 5000, other: 0, subtotal: 66179, discount: 0, gst: 1985, total: 68164 };
    expect(priceCells({ price: 68164, metal_rate: 11380, price_breakup: breakup })).toEqual({
      rate: 11380, metal_amount: 54624, labour_amount: 6555, other_amount: 5000, di_amt: 0, total_before_gst: 66179, gst: 1985, total: 68164,
    });
    expect(priceCells({ price: 0, price_breakup: breakup, rate_missing: 'Set the price first' }).total).toBe('On request');
  });
});

describe('buildWorkbook', () => {
  const allowed = { categories: ['Bangles'], subcategories: ['Kada (Bangles)'], collections: ['Bridal'], stores: ['GOLD', 'WAG'] };
  const book = buildWorkbook([product()], ctx, new Map([['p1', priceCells(undefined)]]), ['Ring size'], allowed, []);

  it('has the four sheets', () => {
    expect(book.SheetNames).toEqual(['Products', 'Sub-items', 'How to fill', 'Allowed values']);
  });

  it("writes the headers in the order of the shop's own sheet, with the filters before Slug", () => {
    const [headers] = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Products, { header: 1 });
    expect(headers).toEqual([
      'Action', 'Tag No / SKU', 'Vch No', 'Vch Date', 'Item', 'HUID', 'Sub Item Name', 'Design Code', 'Center Name', 'Counter Name', 'Labour', 'Pcs',
      'Metal', 'Purity', 'Gross Wt', 'Less Wt', 'Net Wt', 'Rate / g', 'Labour Rate Type', 'Size', 'Labour Rate', 'Labour Amt', 'Oth Gold Wt', 'Other Amt',
      'Di. Pcs', 'Di. Amt', 'Di. Wt', 'Oth. Item Wt', 'Cost MRP', 'MRP', 'Metal Amt', 'Oth. Item Amt', 'Total (no GST)', 'GST', 'Total + GST',
      'Name on website', 'Tag Gen. Date', 'Product Type', 'Brand', 'Category', 'Subcategory', 'Collection', 'Store', 'Status', 'Show on website / app',
      'When sold out', 'Short Description', 'Search Keywords', 'Feature on homepage', 'Recommended Products', 'System Photos', 'Website Photos', 'Description',
      'Attribute: Ring size', 'Slug', 'Last Changed', 'Product ID',
    ]);
    expect(headers).toHaveLength(PRODUCT_COLUMNS.length + 1);
  });

  it('writes weights as numbers and Tag Nos as text', () => {
    const sheet = book.Sheets.Products;
    const [headers] = xlsx.utils.sheet_to_json<string[]>(sheet, { header: 1 });
    const cell = (header: string) => sheet[xlsx.utils.encode_cell({ r: 1, c: headers.indexOf(header) })];
    expect([cell('Gross Wt').t, cell('Gross Wt').v]).toEqual(['n', 5.5]);
    expect([cell('Tag No / SKU').t, cell('Total + GST').v]).toEqual(['s', 'On request']);
    const [subHeaders, line] = xlsx.utils.sheet_to_json<unknown[]>(book.Sheets['Sub-items'], { header: 1 });
    expect(subHeaders).toEqual(['Tag No / SKU', 'No.', 'Type', 'Item Name', 'Diamond Quality', 'Less from net', 'Weight', 'Unit', 'Amount ₹', 'Labour ₹', 'Product ID']);
    expect(line).toEqual(['GBG-8829&GBG-8830', 1, 'Stone', 'SPRING', '', 'Yes', 0.7, 'g', 5000, '', 'p1']);
  });
});

describe('Fixed price products', () => {
  const fixed = product({ components: [{ component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 4.8, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: 1030 }] });

  it('shows the purity Fixed and no labour', () => {
    const cells = productCells(fixed, ctx);
    expect([cells.get('purity'), cells.get('labour_type'), cells.get('labour')]).toEqual(['Fixed', '', '']);
  });

  it('lists Fixed in the allowed purities of every metal and explains Total + GST', () => {
    const book = buildWorkbook([fixed], ctx, new Map(), [], { categories: [], subcategories: [], collections: [], stores: [] }, []);
    const lists = xlsx.utils.sheet_to_json<Record<string, string>>(book.Sheets['Allowed values']);
    for (const metal of ['Gold purity', 'Silver purity', 'Platinum purity']) expect(lists.map((l) => l[metal]).filter(Boolean)).toContain('Fixed');
    const help = xlsx.utils.sheet_to_json<unknown[]>(book.Sheets['How to fill'], { header: 1 }).find((r) => r[0] === 'Products' && r[1] === 'Total + GST');
    expect(help?.slice(2)).toEqual(['Only for Purity Fixed', 'The price on the website today. For Purity Fixed: the price including GST, which you can change.']);
  });
});

describe('tag details', () => {
  const diamond = { component_type: 'DIAMOND', material: 'DIAMOND', purity: 'VS-GH', weight: 0.55, weight_unit: 'CT', metadata: { label: 'DIAMOND', less: true, n: 2 } };
  const typed = { 'Vch No': '1204', 'Vch Date': '2026-04-05', 'Center Name': 'MAIN', Pcs: '2', 'Tag Labour Rate': '900', 'Oth Gold Wt': '0.4', 'Di. Pcs': '14', 'Tag Di. Wt': '0.5', 'Di. Amt': '40000', 'Cost MRP': '125000', MRP: '150000' };
  const breakup = { gold: 54624, diamond: 45500, making: 6555, stone: 5000, other: 0, subtotal: 111679, discount: 0, gst: 3350, total: 115029 };
  const lineOf = (p: SheetProduct, price: Parameters<typeof priceCells>[0]) => {
    const book = buildWorkbook([p], ctx, new Map([['p1', priceCells(price)]]), [], { categories: [], subcategories: [], collections: [], stores: [] }, []);
    const [line] = xlsx.utils.sheet_to_json<Record<string, unknown>>(book.Sheets.Products, { defval: '' });
    return (...headers: string[]) => headers.map((h) => line[h]);
  };
  const priced = { price: 115029, metal_rate: 11380, price_breakup: breakup };

  it('writes the typed details, numbers as numbers', () => {
    const cell = lineOf(product({ metadata: { ...typed } }), undefined);
    expect(cell('Vch No', 'Vch Date', 'Center Name', 'Pcs', 'Labour Rate', 'Oth Gold Wt', 'Di. Pcs', 'Cost MRP', 'MRP')).toEqual(['1204', '2026-04-05', 'MAIN', 2, 900, 0.4, 14, 125000, 150000]);
  });

  it('calculates Metal Amt and the other items', () => {
    expect(lineOf(product(), { ...priced, price_breakup: { ...breakup, diamond: 0 } })('Metal Amt', 'Oth. Item Wt', 'Oth. Item Amt', 'Di. Wt', 'Di. Amt')).toEqual([54624, 0.7, 5000, '', '']);
    // On request: no metal amount, but the sub-items are known
    expect(lineOf(product(), undefined)('Metal Amt', 'Oth. Item Wt', 'Oth. Item Amt')).toEqual(['', 0.7, 5000]);
  });

  it('writes the typed Di. Wt and Di. Amt until there is a Diamond sub-item, then the calculated ones', () => {
    expect(lineOf(product({ metadata: { ...typed } }), priced)('Di. Wt', 'Di. Amt')).toEqual([0.5, 40000]);
    const withDiamond = product({ metadata: { ...typed }, components: [...product().components, diamond] });
    expect(lineOf(withDiamond, priced)('Di. Wt', 'Di. Amt')).toEqual([0.55, 45500]);
    expect(lineOf(withDiamond, undefined)('Di. Wt', 'Di. Amt')).toEqual([0.55, '']);
  });

  it('has no Metal Amt for a Fixed price: its metal and labour are not priced apart', () => {
    const fixed = { price: 1030, metal_rate: null, price_breakup: { ...breakup, gold: 1000, diamond: 0, stone: 0 } };
    expect(lineOf(product(), fixed)('Rate / g', 'Metal Amt')).toEqual(['', '']);
  });

  it('says in How to fill which of them an upload changes', () => {
    const book = buildWorkbook([product()], ctx, new Map(), [], { categories: [], subcategories: [], collections: [], stores: [] }, []);
    const rows = xlsx.utils.sheet_to_json<unknown[]>(book.Sheets['How to fill'], { header: 1 });
    const changed = (header: string) => rows.find((r) => r[0] === 'Products' && r[1] === header)?.[2];
    expect(['Vch No', 'Metal Amt', 'Oth. Item Wt', 'Oth. Item Amt', 'Di. Wt', 'Di. Amt'].map(changed)).toEqual(['Yes', 'No', 'No', 'No', 'Only without a Diamond sub-item', 'Only without a Diamond sub-item']);
  });
});
