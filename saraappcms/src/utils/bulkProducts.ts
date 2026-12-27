/** "Add Multiple Products": what one table row holds, its checks and what is sent to the server. The item math is in itemRow.ts. */
import { linksMainFirst, type Photo } from './photoList.ts';
import { BLANK_TAGS, TAG_COLUMNS, isFixed, itemComponents, itemProblems, netWeight, newKey, tagProblems, type ItemPart, type LabourType, type TagDetails } from './itemRow.ts';

export { blankSubItem, lessWeight, netWeight } from './itemRow.ts';
export type { LabourType, SubItem, SubItemType } from './itemRow.ts';

export interface BulkRow extends ItemPart, TagDetails {
  key: string;
  sku: string;
  /** Empty = Item + Sub Item */
  name: string;
  short_description: string;
  /** Separated by commas */
  keywords: string;
  recommended_product_ids: string[];
  is_featured: boolean;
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

/** Body for POST /pricing/product-preview */
export interface PreviewBody {
  product_id?: string;
  sku?: string;
  category_id?: string;
  branch_id?: string;
  net_weight?: number;
  components: Array<Record<string, unknown>>;
}

export const MAX_ROWS = 100;
/** The homepage has room for this many featured products. */
export const MAX_FEATURED = 6;
/** The server refuses more or longer search keywords. */
export const MAX_KEYWORDS = 30;
export const MAX_KEYWORD_LENGTH = 60;

/** A new row keeps the metal, purity and labour type of the row above, because a tray is usually of one kind. */
export const blankRow = (above?: BulkRow): BulkRow => ({
  ...BLANK_TAGS,
  key: newKey(),
  sku: '',
  name: '',
  material: above?.material ?? 'GOLD',
  purity: above?.purity ?? '22K',
  gross: '',
  labour_type: above?.labour_type ?? 'PERCENT',
  labour_percent: '',
  labour_fixed: '',
  labour_per_gram: '',
  fixed_price: '',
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

export const rowName = (row: Pick<BulkRow, 'name' | 'item' | 'sub_item'>) =>
  (row.name.trim() || [row.item, row.sub_item].map((t) => t.trim()).filter(Boolean).join(' ')).replace(/\s+/g, ' ');

const TAG_KEYS = Object.keys(TAG_COLUMNS) as Array<keyof TagDetails>;
/** Taken over from the row above, so they do not show that somebody typed in a row */
const FROM_ABOVE: Array<keyof TagDetails> = ['counter', 'tag_date'];

/** A row nobody typed in; it is skipped when saving. */
export const isBlank = (row: BulkRow) =>
  ![
    row.sku, row.name, row.gross, row.labour_percent, row.labour_fixed, row.labour_per_gram, row.fixed_price ?? '',
    row.short_description, row.keywords, row.brand, ...TAG_KEYS.filter((k) => !FROM_ABOVE.includes(k)).map((k) => row[k]),
  ].some((v) => v.trim()) &&
  row.subItems.length === 0 &&
  row.system_images.length === 0 &&
  row.images.length === 0 &&
  row.recommended_product_ids.length === 0 &&
  !row.is_featured;

export const keywordsOf = (row: Pick<BulkRow, 'keywords'>) => row.keywords.split(',').map((k) => k.trim()).filter(Boolean);

/** Search keyword problems, as the server would refuse them */
export function keywordProblems(row: Pick<BulkRow, 'keywords'>): string[] {
  const keywords = keywordsOf(row);
  return [
    ...(keywords.length > MAX_KEYWORDS ? [`Search keywords: at most ${MAX_KEYWORDS}`] : []),
    ...(keywords.some((k) => k.length > MAX_KEYWORD_LENGTH) ? [`Search keywords: each at most ${MAX_KEYWORD_LENGTH} letters, separated by commas`] : []),
  ];
}

/** Meant for the website and app, but not shown there until it has a website photo. */
export const needsPhoto = (row: BulkRow, shared: SharedSettings) => (row.on_website_app ?? shared.on_website_app) && row.images.length === 0;

/** Labour to start from when a row changes from "% of Amount" to Fixed (rupees) or Per gram (rupees per gram): today's labour. */
export function labourAtTodaysRate(row: BulkRow, ratePerGram: number | null | undefined, type: LabourType): string {
  const percent = num(row.labour_percent);
  if (!ratePerGram || percent <= 0) return '';
  if (type === 'PER_GRAM') return String(Math.round(ratePerGram * percent) / 100);
  return netWeight(row) > 0 ? String(Math.round((netWeight(row) * ratePerGram * percent) / 100)) : '';
}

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
    list.push(...itemProblems(row), ...tagProblems(row), ...keywordProblems(row));
    if (row.is_featured && ++featured > MAX_FEATURED) list.push(`The homepage can feature only ${MAX_FEATURED} products`);
    if (list.length) problems[row.key] = list;
  });
  return problems;
}

/** Body for POST /pricing/product-preview, or null while the row cannot be priced yet. */
export function previewBody(row: BulkRow, shared: SharedSettings): PreviewBody | null {
  // A Fixed row is priced by its typed price, so it needs no weight
  if (!row.purity.trim() || (!isFixed(row) && netWeight(row) <= 0)) return null;
  return {
    category_id: (row.category_id ?? shared.category_id) || undefined,
    branch_id: (row.branch_ids ?? shared.branch_ids)[0] || undefined,
    net_weight: Math.max(netWeight(row), 0),
    components: itemComponents(row).map((c) => ({ ...c, metadata: undefined })),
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
    net_weight: Math.max(netWeight(row), 0),
    components: itemComponents(row),
    system_photos: linksMainFirst(row.system_images),
    images: row.images.map((img, i) => ({ ...img, sort_order: i })),
    tag_details: Object.fromEntries(TAG_KEYS.map((k) => [k, row[k].trim()]).filter(([, v]) => v)),
  };
}
