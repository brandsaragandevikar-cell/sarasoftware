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
    expect(priceCells({ price: 68164, metal_rate: 11380, price_breakup: breakup })).toEqual({ rate: 11380, labour_amount: 6555, other_amount: 5000, total_before_gst: 66179, gst: 1985, total: 68164 });
    expect(priceCells({ price: 0, price_breakup: breakup, rate_missing: 'Set the price first' }).total).toBe('On request');
  });
});

describe('buildWorkbook', () => {
  const allowed = { categories: ['Bangles'], subcategories: ['Kada (Bangles)'], collections: ['Bridal'], stores: ['GOLD', 'WAG'] };
  const book = buildWorkbook([product()], ctx, new Map([['p1', priceCells(undefined)]]), ['Ring size'], allowed, []);

  it('has the four sheets', () => {
    expect(book.SheetNames).toEqual(['Products', 'Sub-items', 'How to fill', 'Allowed values']);
  });

  it('writes the headers in the order of the screen, with the filters before Slug', () => {
    const [headers] = xlsx.utils.sheet_to_json<string[]>(book.Sheets.Products, { header: 1 });
    expect(headers.slice(0, 4)).toEqual(['Action', 'Tag No / SKU', 'HUID', 'Item']);
    expect(headers.slice(-4)).toEqual(['Attribute: Ring size', 'Slug', 'Last Changed', 'Product ID']);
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
