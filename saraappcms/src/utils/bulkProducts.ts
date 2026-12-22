/** "Add Multiple Products": what one table row holds, its weights, its checks and what is sent to the server. */
import { linksMainFirst, type Photo } from './photoList.ts';

export type LabourType = 'PERCENT' | 'FIXED';
export type SubItemType = 'STONE' | 'DIAMOND' | 'OTHER';

export interface SubItem {
  key: string;
  type: SubItemType;
  name: string;
  /** Diamond only; empty = Standard */
  quality: string;
  /** Taken off the gross weight to get the net weight */
  less: boolean;
  /** Grams, or carat for a diamond */
  weight: string;
  amount: string;
  labour: string;
}

export interface BulkRow {
  key: string;
  sku: string;
  huid: string;
  item: string;
  sub_item: string;
  /** Empty = Item + Sub Item */
  name: string;
  size: string;
  design_code: string;
  material: string;
  purity: string;
  gross: string;
  labour_type: LabourType;
  labour_percent: string;
  labour_fixed: string;
  counter: string;
  tag_date: string;
  short_description: string;
  /** Separated by commas */
  keywords: string;
  recommended_product_ids: string[];
  is_featured: boolean;
  subItems: SubItem[];
  /** Seen in the CMS only */
  system_images: Photo[];
  /** Shown on the website and app */
  images: Photo[];
  /** Own values of this row; null = same as the settings for all rows */
  category_id: string | null;
  collection_id: string | null;
  product_type: string | null;
  /** Empty = same as the settings for all rows */
  brand: string;
  /** '' = the website setting */
  sold_out_display: string | null;
  status: string | null;
  on_website_app: boolean | null;
  branch_ids: string[] | null;
}

export interface SharedSettings {
  category_id: string;
  collection_id: string;
  status: string;
  on_website_app: boolean;
  branch_ids: string[];
  product_type: string;
  brand: string;
  /** '' = the website setting */
  sold_out_display: string;
}

export const MAX_ROWS = 100;
/** The homepage has room for this many featured products. */
export const MAX_FEATURED = 6;
/** The server refuses more or longer search keywords. */
const MAX_KEYWORDS = 30;
const MAX_KEYWORD_LENGTH = 60;
const CARAT_IN_GRAMS = 0.2;

/** Random, because rows also come back from a saved draft */
const newKey = () => Math.random().toString(36).slice(2, 12);

export const blankSubItem = (): SubItem => ({ key: newKey(), type: 'STONE', name: '', quality: '', less: true, weight: '', amount: '', labour: '' });

/** A new row keeps the metal, purity and labour type of the row above, because a tray is usually of one kind. */
export const blankRow = (above?: BulkRow): BulkRow => ({
  key: newKey(),
  sku: '',
  huid: '',
  item: '',
  sub_item: '',
  name: '',
  size: '',
  design_code: '',
  material: above?.material ?? 'GOLD',
  purity: above?.purity ?? '22K',
  gross: '',
  labour_type: above?.labour_type ?? 'PERCENT',
  labour_percent: '',
  labour_fixed: '',
  counter: above?.counter ?? '',
  tag_date: above?.tag_date ?? '',
  short_description: '',
  keywords: '',
  recommended_product_ids: [],
  is_featured: false,
  subItems: [],
  system_images: [],
  images: [],
  category_id: null,
  collection_id: null,
  product_type: null,
  brand: '',
  sold_out_display: null,
  status: null,
  on_website_app: null,
  branch_ids: null,
});

/** A row of a saved draft. Details that did not exist when it was saved start empty. */
export const restoreRow = (saved: Partial<BulkRow>): BulkRow => ({ ...blankRow(), ...saved });

/** Everything except what belongs to one piece only: tag number, HUID, photos and the homepage choice. */
export const copyRow = (row: BulkRow): BulkRow => ({
  ...row,
  key: newKey(),
  sku: '',
  huid: '',
  system_images: [],
  images: [],
  is_featured: false,
  subItems: row.subItems.map((s) => ({ ...s, key: newKey() })),
});

const num = (v: string) => (v.trim() === '' ? 0 : Number(v) || 0);
const optional = (v: string) => (v.trim() === '' ? undefined : Number(v));
const grams = (v: number) => Math.round(v * 1000) / 1000;

export const lessWeight = (row: BulkRow) =>
  grams(row.subItems.reduce((sum, s) => sum + (s.less ? num(s.weight) * (s.type === 'DIAMOND' ? CARAT_IN_GRAMS : 1) : 0), 0));
export const netWeight = (row: BulkRow) => grams(num(row.gross) - lessWeight(row));

export const rowName = (row: BulkRow) => (row.name.trim() || [row.item, row.sub_item].map((t) => t.trim()).filter(Boolean).join(' ')).replace(/\s+/g, ' ');

/** A row nobody typed in; it is skipped when saving. */
export const isBlank = (row: BulkRow) =>
  ![
    row.sku, row.huid, row.item, row.sub_item, row.name, row.size, row.design_code, row.gross, row.labour_percent, row.labour_fixed,
    row.short_description, row.keywords, row.brand,
  ].some((v) => v.trim()) &&
  row.subItems.length === 0 &&
  row.system_images.length === 0 &&
  row.images.length === 0 &&
  row.recommended_product_ids.length === 0 &&
  !row.is_featured;

const keywordsOf = (row: BulkRow) => row.keywords.split(',').map((k) => k.trim()).filter(Boolean);

/** Meant for the website and app, but not shown there until it has a website photo. */
export const needsPhoto = (row: BulkRow, shared: SharedSettings) => (row.on_website_app ?? shared.on_website_app) && row.images.length === 0;

/** Labour in rupees to start from when a row changes from "% of Amount" to "Fixed": today's amount. */
export const labourAtTodaysRate = (row: BulkRow, ratePerGram: number | null | undefined) =>
  ratePerGram && num(row.labour_percent) > 0 && netWeight(row) > 0 ? String(Math.round((netWeight(row) * ratePerGram * num(row.labour_percent)) / 100)) : '';

/** What is wrong with each filled row, by row key. `featuredNow` = saved products that are on the homepage already. */
export function checkRows(rows: BulkRow[], featuredNow = 0): Record<string, string[]> {
  const problems: Record<string, string[]> = {};
  let featured = featuredNow;
  const firstRowOf = new Map<string, number>();
  rows.forEach((row, i) => {
    if (isBlank(row)) return;
    const list: string[] = [];
    const sku = row.sku.trim().toUpperCase();
    if (!sku) list.push('Tag No is missing');
    else if (firstRowOf.has(sku)) list.push(`Tag No is the same as in row ${firstRowOf.get(sku)! + 1}`);
    else firstRowOf.set(sku, i);
    if (!rowName(row)) list.push('Item is missing');
    if (!row.purity.trim()) list.push('Purity is missing');
    if (num(row.gross) <= 0) list.push('Gross weight is missing');
    else if (netWeight(row) <= 0) list.push('Sub-items weigh as much as the gross weight or more');
    // Without an amount the default making charge would be used, and that one follows the Live Rate
    if (row.labour_type === 'FIXED' && num(row.labour_fixed) <= 0) list.push('Enter the Fixed labour in rupees');
    const keywords = keywordsOf(row);
    if (keywords.length > MAX_KEYWORDS) list.push(`Search keywords: at most ${MAX_KEYWORDS}`);
    if (keywords.some((k) => k.length > MAX_KEYWORD_LENGTH)) list.push(`Search keywords: each at most ${MAX_KEYWORD_LENGTH} letters, separated by commas`);
    if (row.is_featured && ++featured > MAX_FEATURED) list.push(`The homepage can feature only ${MAX_FEATURED} products`);
    row.subItems.forEach((s, n) => {
      if (s.type === 'DIAMOND' && num(s.weight) <= 0) list.push(`Sub-item ${n + 1}: enter the diamond weight in carat`);
      else if (s.type !== 'DIAMOND' && !s.name.trim()) list.push(`Sub-item ${n + 1}: enter the name`);
    });
    if (list.length) problems[row.key] = list;
  });
  return problems;
}

/** Price rows in the form the pricing engine reads. The metal rate itself is never saved: it comes from Live Rates. */
export function rowComponents(row: BulkRow) {
  const purity = row.purity.trim();
  return [
    {
      component_type: 'METAL',
      material: row.material,
      purity,
      weight: Math.max(netWeight(row), 0),
      weight_unit: 'GM',
      rate_source: `${row.material}_${purity}`,
      labour_type: row.labour_type,
      ...(row.labour_type === 'PERCENT' ? { percentage_charge: optional(row.labour_percent) } : { labour_amount: optional(row.labour_fixed) }),
    },
    ...row.subItems.map((s) => ({
      component_type: s.type,
      weight: optional(s.weight),
      labour_type: 'FIXED' as const,
      labour_amount: optional(s.labour),
      ...(s.type === 'DIAMOND'
        ? { material: 'DIAMOND', purity: s.quality || undefined, weight_unit: 'CT', rate_source: 'DIAMOND' }
        : { weight_unit: 'GM', fixed_charge: optional(s.amount) }),
      metadata: { label: s.name.trim() || (s.type === 'DIAMOND' ? 'DIAMOND' : ''), less: s.less },
    })),
  ];
}

/** Body for POST /pricing/product-preview, or null while the row cannot be priced yet. */
export function previewBody(row: BulkRow, shared: SharedSettings) {
  if (netWeight(row) <= 0 || !row.purity.trim()) return null;
  return {
    category_id: (row.category_id ?? shared.category_id) || undefined,
    branch_id: (row.branch_ids ?? shared.branch_ids)[0] || undefined,
    net_weight: netWeight(row),
    components: rowComponents(row).map((c) => ({ ...c, metadata: undefined })),
  };
}

export function rowPayload(row: BulkRow, shared: SharedSettings) {
  return {
    sku: row.sku.trim(),
    name: rowName(row),
    category_id: (row.category_id ?? shared.category_id) || undefined,
    collection_id: (row.collection_id ?? shared.collection_id) || undefined,
    status: row.status ?? shared.status,
    on_website_app: row.on_website_app ?? shared.on_website_app,
    sold_out_display: (row.sold_out_display ?? shared.sold_out_display) || null,
    is_featured: row.is_featured,
    product_type: row.product_type ?? shared.product_type,
    brand: row.brand.trim() || shared.brand.trim() || undefined,
    keywords: keywordsOf(row),
    short_description: row.short_description.trim() || undefined,
    recommended_product_ids: row.recommended_product_ids,
    branch_ids: row.branch_ids ?? shared.branch_ids,
    gross_weight: num(row.gross),
    net_weight: netWeight(row),
    components: rowComponents(row),
    system_photos: linksMainFirst(row.system_images),
    images: row.images.map((img, i) => ({ ...img, sort_order: i })),
    tag_details: {
      huid: row.huid.trim(),
      item: row.item.trim(),
      sub_item: row.sub_item.trim(),
      size: row.size.trim(),
      design_code: row.design_code.trim(),
      counter: row.counter.trim(),
      tag_date: row.tag_date,
    },
  };
}
