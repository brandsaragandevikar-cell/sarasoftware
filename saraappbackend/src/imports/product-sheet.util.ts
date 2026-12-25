/**
 * The product Excel of "Edit existing products": one line per product on "Products" and one line per sub-item on
 * "Sub-items", in the columns and words of the Edit Product screen. The download writes it and the upload reads it.
 */
import * as xlsx from 'xlsx';
import { GOLD_PURITIES, productFacts, type ProductForFacts } from '../search/product-facts.util';
import { isFixed, itemFromSaved, labourOf, lessWeight, netWeight, tagDetailsOf, type LabourType, type SavedComponent, type SubItemType } from '../products/item-row';
import { ATTRIBUTE_PREFIX, DIAMOND_QUALITIES, type ImportContext } from './import-plan.util';

export const PRODUCT_SHEET = 'Products';
export const SUB_ITEM_SHEET = 'Sub-items';
/** Excel cannot hold a longer text in one cell */
export const MAX_CELL = 32_000;
export const EXCEL_TEXT_LIMIT_NOTE = 'Too long for Excel: edit it in the CMS. Leave this cell empty to keep the text.';

export interface SheetColumn {
  key: string;
  header: string;
  aliases?: string[];
  /** Written for reading; the upload never changes anything from it */
  readOnly?: boolean;
  help: string;
}

export const PRODUCT_COLUMNS: SheetColumn[] = [
  { key: 'action', header: 'Action', help: 'DELETE deletes the product, after you confirm it on the check page.' },
  { key: 'sku', header: 'Tag No / SKU', aliases: ['SKU', 'Tag No'], help: 'Finds a new product. Changing it changes the Tag No of the product.' },
  { key: 'huid', header: 'HUID', help: '' },
  { key: 'item', header: 'Item', help: '' },
  { key: 'sub_item', header: 'Sub Item Name', help: '' },
  { key: 'size', header: 'Size', help: '' },
  { key: 'design_code', header: 'Design Code', help: '' },
  { key: 'metal', header: 'Metal', help: 'Gold, Silver or Platinum. Diamonds are sub-items.' },
  { key: 'purity', header: 'Purity', help: 'Gold: 24K, 22K, 20K, 18K, 14K, 9K. Silver: 92.5 or 999. Platinum: 950. Fixed: a set price, typed in Total + GST.' },
  { key: 'gross', header: 'Gross Wt', help: 'Grams.' },
  { key: 'less', header: 'Less Wt', readOnly: true, help: 'The sub-items with Less from net = Yes.' },
  { key: 'net', header: 'Net Wt', readOnly: true, help: 'Gross Wt minus Less Wt.' },
  { key: 'rate', header: 'Rate / g', readOnly: true, help: 'Live Rate of the metal.' },
  { key: 'labour_type', header: 'Labour Rate Type', help: '% of Amount, Fixed or Per gram.' },
  { key: 'labour', header: 'Labour', help: '% for % of Amount, rupees for Fixed, rupees per gram for Per gram. 0 = no labour. CLEAR = labour from the Pricing Rules.' },
  { key: 'labour_amount', header: 'Labour Amt', readOnly: true, help: '' },
  { key: 'other_amount', header: 'Other Amt', readOnly: true, help: 'Stones, diamonds and other sub-items.' },
  { key: 'total_before_gst', header: 'Total (no GST)', readOnly: true, help: '' },
  { key: 'gst', header: 'GST', readOnly: true, help: '' },
  { key: 'total', header: 'Total + GST', readOnly: true, help: 'The price on the website today. For Purity Fixed: the price including GST, which you can change.' },
  { key: 'name', header: 'Name on website', aliases: ['Name'], help: 'CLEAR = Item and Sub Item Name.' },
  { key: 'counter', header: 'Counter Name', help: '' },
  { key: 'tag_date', header: 'Tag Date', help: 'For example 2025-11-15 or 15-11-2025.' },
  { key: 'product_type', header: 'Product Type', help: 'Jewellery, Coin or bar, Accessory, Watch, or Murti or frame.' },
  { key: 'brand', header: 'Brand', help: '' },
  { key: 'category', header: 'Category', help: 'A category from the "Allowed values" sheet.' },
  { key: 'subcategory', header: 'Subcategory', help: 'Must belong to the category.' },
  { key: 'collection', header: 'Collection', help: '' },
  { key: 'stores', header: 'Store', aliases: ['Available At', 'Stores'], help: 'Store codes from "Allowed values", separated by commas.' },
  { key: 'status', header: 'Status', help: 'Active, Draft or Inactive.' },
  { key: 'on_website_app', header: 'Show on website / app', help: 'Yes or No.' },
  { key: 'sold_out_display', header: 'When sold out', help: 'Use the website setting, Show as unavailable, or Hide from website and app.' },
  { key: 'short_description', header: 'Short Description', help: '' },
  { key: 'keywords', header: 'Search Keywords', aliases: ['Keywords'], help: 'Separated by commas.' },
  { key: 'is_featured', header: 'Feature on homepage', aliases: ['Featured'], help: 'Yes or No. The homepage has room for 6.' },
  { key: 'recommended', header: 'Recommended Products', help: 'Tag Nos separated by commas.' },
  { key: 'system_photos', header: 'System Photos', help: 'Links, one per line, the main photo first. Only for the CMS.' },
  { key: 'website_photos', header: 'Website Photos', help: 'Links, one per line, the main photo first. A new https:// link is copied into our storage.' },
  { key: 'description', header: 'Description', help: 'The long description.' },
  { key: 'slug', header: 'Slug', readOnly: true, help: 'Web address. It never changes, so old links keep working.' },
  { key: 'last_changed', header: 'Last Changed', readOnly: true, help: 'Do not change: it connects the line with its product.' },
  { key: 'product_id', header: 'Product ID', readOnly: true, help: 'Do not change: it connects the line with its product. Empty = a new product.' },
];

export const SUB_ITEM_COLUMNS: SheetColumn[] = [
  { key: 'sku', header: 'Tag No / SKU', aliases: ['SKU', 'Tag No'], help: 'The product of this sub-item.' },
  { key: 'no', header: 'No.', help: 'Order of the sub-items of one product.' },
  { key: 'type', header: 'Type', help: 'Stone, Diamond or Other.' },
  { key: 'name', header: 'Item Name', help: 'For example SPRING. LESS WT is weight taken off without an amount.' },
  { key: 'quality', header: 'Diamond Quality', help: 'VVS-EF, VS-GH or SI-IJ. Empty = Standard.' },
  { key: 'less', header: 'Less from net', help: 'Yes: its weight is taken off the gross weight. Empty = Yes.' },
  { key: 'weight', header: 'Weight', help: 'Grams; carat for a diamond.' },
  { key: 'unit', header: 'Unit', readOnly: true, help: 'g or ct.' },
  { key: 'amount', header: 'Amount ₹', help: 'Not for a diamond: its amount comes from the Live Rate.' },
  { key: 'labour', header: 'Labour ₹', help: '' },
  { key: 'product_id', header: 'Product ID', readOnly: true, help: 'Do not change. Empty for a sub-item of a new product.' },
];

export const LABOUR_TYPE_LABELS: Record<LabourType, string> = { PERCENT: '% of Amount', FIXED: 'Fixed', PER_GRAM: 'Per gram' };
export const SOLD_OUT_LABELS: Record<string, string> = { '': 'Use the website setting', SHOW_UNAVAILABLE: 'Show as unavailable', HIDE: 'Hide from website and app' };
export const PRODUCT_TYPE_LABELS: Record<string, string> = { JEWELLERY: 'Jewellery', COIN: 'Coin or bar', ACCESSORY: 'Accessory', WATCH: 'Watch', MURTI: 'Murti or frame' };
export const STATUS_LABELS: Record<string, string> = { ACTIVE: 'Active', DRAFT: 'Draft', INACTIVE: 'Inactive' };
export const SUB_TYPE_LABELS: Record<SubItemType, string> = { STONE: 'Stone', DIAMOND: 'Diamond', OTHER: 'Other' };
export const METAL_LABELS: Record<string, string> = { GOLD: 'Gold', SILVER: 'Silver', PLATINUM: 'Platinum' };

/** Price columns, from the pricing engine */
/** How the purity code FIXED is written in the Excel */
export const FIXED_LABEL = 'Fixed';

export const PRICE_KEYS = ['rate', 'labour_amount', 'other_amount', 'total_before_gst', 'gst', 'total'] as const;
const NUMBER_KEYS = new Set(['gross', 'less', 'net', 'labour', ...PRICE_KEYS]);
const SUB_NUMBER_KEYS = new Set(['no', 'weight', 'amount', 'labour']);

/** A product with everything the sheet shows */
export interface SheetProduct extends ProductForFacts {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string | null;
  short_description: string | null;
  status: string;
  is_featured: boolean;
  brand: string | null;
  keywords: string[];
  category_id: string | null;
  collection_id: string | null;
  product_type: string | null;
  on_website_app: boolean;
  sold_out_display: string | null;
  system_photos: string[];
  updated_at: Date;
  components: SavedComponent[] & ProductForFacts['components'];
  collection?: { name: string } | null;
  branches: Array<{ branch_id: string; availability_status: string; branch?: { code: string; status?: string } | null }>;
  images: Array<{ id: string; image_url: string; is_primary: boolean; sort_order: number }>;
  recommendations: Array<{ recommended_product: { id: string; sku: string } }>;
  jewelleryPieces: Array<Record<string, unknown>>;
}

export type PriceCells = Record<(typeof PRICE_KEYS)[number], number | string>;

const show = (n: number) => String(Math.round(n * 1000) / 1000);

/** The product as an item row, with the known metal and purity for one without price details */
export function sheetItem(p: SheetProduct) {
  const facts = productFacts(p);
  return itemFromSaved(p, { material: facts.materials.find((m) => m !== 'DIAMOND') ?? null, purity: facts.purity, gross: facts.gross_weight, net: facts.net_weight });
}

/** Website photos, the main one first */
export const websitePhotos = (p: Pick<SheetProduct, 'images'>) =>
  [...p.images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order).map((i) => i.image_url);

/** The current details of a product, one text per column. The download writes these and the upload is compared with them. */
export function productCells(p: SheetProduct, ctx: Pick<ImportContext, 'categories'>): Map<string, string> {
  const { item, unfit } = sheetItem(p);
  const tags = tagDetailsOf(p.metadata);
  const category = ctx.categories.find((c) => c.id === p.category_id);
  const parent = category?.parent_id ? ctx.categories.find((c) => c.id === category.parent_id) : undefined;
  // Price details the table cannot show: the saved weights, not the table's
  const savedNet = p.components.find((c) => c.component_type === 'METAL')?.weight || p.net_weight || 0;
  const weights = unfit
    ? { less: show(Math.max((p.gross_weight ?? 0) - savedNet, 0)), net: show(savedNet) }
    : item.gross === ''
      ? { less: '', net: '' }
      : { less: show(lessWeight(item)), net: show(netWeight(item)) };
  const cells: Array<[string, string]> = [
    ['sku', p.sku],
    ['huid', tags.huid],
    ['item', tags.item],
    ['sub_item', tags.sub_item],
    ['size', tags.size],
    ['design_code', tags.design_code],
    ['metal', METAL_LABELS[item.material] ?? item.material],
    ['purity', isFixed(item) ? FIXED_LABEL : item.purity],
    ['gross', item.gross],
    ['less', weights.less],
    ['net', weights.net],
    // A Fixed product has no labour: its price is the one typed
    ['labour_type', isFixed(item) ? '' : LABOUR_TYPE_LABELS[item.labour_type]],
    ['labour', isFixed(item) ? '' : labourOf(item)],
    ['name', p.name],
    ['counter', tags.counter],
    ['tag_date', tags.tag_date],
    ['product_type', PRODUCT_TYPE_LABELS[p.product_type ?? 'JEWELLERY'] ?? p.product_type ?? ''],
    ['brand', p.brand ?? ''],
    ['category', (parent ?? category)?.name ?? ''],
    ['subcategory', parent ? category!.name : ''],
    ['collection', p.collection?.name ?? ''],
    ['stores', p.branches.filter((b) => b.availability_status === 'ACTIVE' && b.branch).map((b) => b.branch!.code).sort().join(', ')],
    ['status', STATUS_LABELS[p.status] ?? p.status],
    ['on_website_app', p.on_website_app ? 'Yes' : 'No'],
    ['sold_out_display', SOLD_OUT_LABELS[p.sold_out_display ?? ''] ?? p.sold_out_display ?? ''],
    ['short_description', p.short_description ?? ''],
    ['keywords', p.keywords.join(', ')],
    ['is_featured', p.is_featured ? 'Yes' : 'No'],
    ['recommended', p.recommendations.map((r) => r.recommended_product.sku).join(', ')],
    ['system_photos', p.system_photos.join('\n')],
    ['website_photos', websitePhotos(p).join('\n')],
    ['description', p.description ?? ''],
    ...productFacts(p).attributes.map((a): [string, string] => [`${ATTRIBUTE_PREFIX}${a.label}`, a.value]),
    ['slug', p.slug],
  ];
  return new Map(cells);
}

/** The sub-items of a product, one line each, as the Sub-items sheet shows them */
export function subItemLines(p: SheetProduct): Array<Map<string, string>> {
  return sheetItem(p).item.subItems.map(
    (s, i) =>
      new Map([
        ['sku', p.sku],
        ['no', String(i + 1)],
        ['type', SUB_TYPE_LABELS[s.type]],
        ['name', s.name],
        ['quality', s.quality],
        ['less', s.less ? 'Yes' : 'No'],
        ['weight', s.weight],
        ['unit', s.type === 'DIAMOND' ? 'ct' : 'g'],
        ['amount', s.type === 'DIAMOND' ? '' : s.amount],
        ['labour', s.labour],
        ['product_id', p.id],
      ]),
  );
}

/** The price columns of one product, from the pricing engine; On request when there is no price */
export function priceCells(
  priced: { price: number; metal_rate?: number | null; rate_missing?: string; price_breakup: { making: number; stone: number; other: number; diamond: number; subtotal: number; discount: number; gst: number } } | undefined,
): PriceCells {
  if (!priced || priced.rate_missing || !priced.price) return { rate: '', labour_amount: '', other_amount: '', total_before_gst: '', gst: '', total: 'On request' };
  const b = priced.price_breakup;
  return {
    rate: priced.metal_rate ?? '',
    labour_amount: b.making,
    other_amount: b.stone + b.other + b.diamond,
    total_before_gst: b.subtotal - b.discount,
    gst: b.gst,
    total: priced.price,
  };
}

const asNumber = (value: string | number) => (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : value);

function sheetOf(rows: Array<Array<string | number>>, widths: number[]) {
  const sheet = xlsx.utils.aoa_to_sheet(rows);
  sheet['!cols'] = widths.map((wch) => ({ wch }));
  sheet['!autofilter'] = { ref: xlsx.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(rows.length - 1, 0), c: Math.max(rows[0].length - 1, 0) } }) };
  return sheet;
}

export interface AllowedValues {
  categories: string[];
  /** "Kada (Bangles)" */
  subcategories: string[];
  collections: string[];
  stores: string[];
  /** "Rings: Ring size" */
  filters?: string[];
}

/** The whole Excel: Products, Sub-items, How to fill and Allowed values. `attributes` are the filter labels of all categories. */
export function buildWorkbook(
  products: SheetProduct[],
  ctx: Pick<ImportContext, 'categories'>,
  prices: Map<string, PriceCells>,
  attributes: string[],
  allowed: AllowedValues,
  notes: string[][],
): xlsx.WorkBook {
  const at = PRODUCT_COLUMNS.findIndex((c) => c.key === 'slug');
  const columns = [
    ...PRODUCT_COLUMNS.slice(0, at),
    ...attributes.map((a) => ({ key: `${ATTRIBUTE_PREFIX}${a}`, header: `Attribute: ${a}`, help: '' })),
    ...PRODUCT_COLUMNS.slice(at),
  ];
  const tooLong: string[][] = [];
  const lines = products.map((p) => {
    const cells = productCells(p, ctx);
    const price = prices.get(p.id) ?? priceCells(undefined);
    const extra: Record<string, string> = { last_changed: p.updated_at.toISOString(), product_id: p.id };
    return columns.map(({ key, header }) => {
      const value = key in price ? price[key as keyof PriceCells] : (extra[key] ?? cells.get(key) ?? '');
      if (typeof value === 'string' && value.length > MAX_CELL) {
        tooLong.push([p.sku, header, EXCEL_TEXT_LIMIT_NOTE]);
        return '';
      }
      // Weights and amounts as numbers, so they can be sorted and added up; codes stay text
      return NUMBER_KEYS.has(key) ? asNumber(value) : value;
    });
  });
  const wide: Record<string, number> = { name: 28, short_description: 40, description: 40, system_photos: 40, website_photos: 40, recommended: 24, keywords: 24 };
  const productSheet = sheetOf([columns.map((c) => c.header), ...lines], columns.map((c) => wide[c.key] ?? Math.max(10, c.header.length + 2)));

  const subLines = products.flatMap((p) => subItemLines(p).map((line) => SUB_ITEM_COLUMNS.map(({ key }) => (SUB_NUMBER_KEYS.has(key) ? asNumber(line.get(key) ?? '') : (line.get(key) ?? '')))));
  const subSheet = sheetOf([SUB_ITEM_COLUMNS.map((c) => c.header), ...subLines], SUB_ITEM_COLUMNS.map((c) => (c.key === 'name' ? 24 : c.key === 'product_id' ? 38 : Math.max(10, c.header.length + 2))));

  const help = xlsx.utils.aoa_to_sheet([
    ['How this Excel works'],
    ['Empty cell', 'Nothing changes: the product keeps its value.'],
    ['CLEAR in a cell', 'Makes the value empty.'],
    ['DELETE in the column Action', 'Deletes the product, after you confirm it on the check page. Taking a line out of this file deletes nothing.'],
    ['New product', 'Add a line at the end of Products and leave Product ID empty. Its sub-items go on Sub-items with the same Tag No.'],
    ['Sheet Sub-items', 'The complete list: a product gets exactly the sub-items listed there. Without the Sub-items sheet, sub-items stay as they are.'],
    ['Read only', 'Less Wt, Net Wt, Rate / g, Labour Amt, Other Amt, Total (no GST), GST, Total + GST and Slug come from the CMS and the Live Rates.'],
    ['Purity Fixed', 'The product costs the price in Total + GST, GST included, whatever the Live Rates. Labour and sub-item amounts are not added.'],
    ['Do not change', 'Product ID and Last Changed. They connect each line with its product.'],
    ...notes,
    ...tooLong,
    [],
    ['Sheet', 'Column', 'Changed by upload', 'How to fill it in'],
    ...columns.map((c) => [PRODUCT_SHEET, c.header, c.key === 'total' ? 'Only for Purity Fixed' : 'readOnly' in c && c.readOnly ? 'No' : 'Yes', c.help || (c.key.startsWith(ATTRIBUTE_PREFIX) ? 'Only for categories with this filter, see "Allowed values".' : '')]),
    ...SUB_ITEM_COLUMNS.map((c) => [SUB_ITEM_SHEET, c.header, c.readOnly ? 'No' : 'Yes', c.help]),
  ]);
  help['!cols'] = [{ wch: 28 }, { wch: 26 }, { wch: 18 }, { wch: 110 }];

  const lists: Array<[string, string[]]> = [
    ['Category', allowed.categories],
    ['Subcategory (of)', allowed.subcategories],
    ['Collection', allowed.collections],
    ['Metal', Object.values(METAL_LABELS)],
    ['Gold purity', [...GOLD_PURITIES, FIXED_LABEL]],
    ['Silver purity', ['92.5', '999', FIXED_LABEL]],
    ['Platinum purity', ['950', FIXED_LABEL]],
    ['Labour Rate Type', Object.values(LABOUR_TYPE_LABELS)],
    ['Product Type', Object.values(PRODUCT_TYPE_LABELS)],
    ['Status', Object.values(STATUS_LABELS)],
    ['Store', allowed.stores],
    ['Show on website / app', ['Yes', 'No']],
    ['When sold out', Object.values(SOLD_OUT_LABELS)],
    ['Feature on homepage', ['Yes', 'No']],
    ['Sub-item Type', Object.values(SUB_TYPE_LABELS)],
    ['Diamond Quality', DIAMOND_QUALITIES],
    ['Less from net', ['Yes', 'No']],
    ['Filter attributes', allowed.filters ?? []],
  ];
  const longest = Math.max(...lists.map(([, v]) => v.length));
  const allowedSheet = xlsx.utils.aoa_to_sheet([lists.map(([h]) => h), ...Array.from({ length: longest }, (_, i) => lists.map(([, v]) => v[i] ?? ''))]);
  allowedSheet['!cols'] = lists.map(([h, v]) => ({ wch: Math.max(h.length, ...v.map((x) => x.length)) + 2 }));

  const book = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(book, productSheet, PRODUCT_SHEET);
  xlsx.utils.book_append_sheet(book, subSheet, SUB_ITEM_SHEET);
  xlsx.utils.book_append_sheet(book, help, 'How to fill');
  xlsx.utils.book_append_sheet(book, allowedSheet, 'Allowed values');
  return book;
}
