import { goldPurityFromText } from '../common/utils/rate-rules.util';

/**
 * The one place that decides what a product is made of, for the search filters, the product page and the cards.
 *
 * Sources, best first: price components (CMS), barcoded stock pieces, then the columns of the imported ERP sheet
 * (kept in Product.metadata). Descriptions are used last and only for the gold purity: many imported
 * descriptions were copied between products (silver necklaces described as 22 Karat gold).
 */

export const PRODUCT_TYPES = ['JEWELLERY', 'COIN', 'ACCESSORY', 'WATCH', 'MURTI'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const GOLD_PURITIES = ['24K', '22K', '20K', '18K', '14K', '9K'] as const;
/** Purity filter value for silver ornaments (the website shows it as "Silver Ornaments"). */
export const SILVER_ORNAMENTS = '92.5';

/** Everything in this CMS category is a coin or bar, whatever its product type says. */
const COIN_CATEGORY = 'coins-bullion';

export type AttributeDefinition = { key: string; label: string; unit?: string };
export const ATTRIBUTE_KEY = /^[a-z][a-z0-9_]{0,39}$/;

type Loose = Record<string, unknown>;

export interface ProductForFacts {
  name?: string | null;
  description?: string | null;
  short_description?: string | null;
  product_type?: string | null;
  gross_weight?: number | null;
  net_weight?: number | null;
  metadata?: unknown;
  attributes?: unknown;
  category?: { slug: string; attribute_schema?: unknown } | null;
  components?: Array<{ component_type: string; material?: string | null; purity?: string | null; weight?: number | null }>;
  jewelleryPieces?: Array<Loose>;
  branches?: Array<{ branch_id?: string; availability_status?: string; stock_quantity?: number; branch?: { status?: string } | null }>;
}

export interface ProductFacts {
  product_type: ProductType;
  is_coin: boolean;
  primary_metal: string | null;
  /** Every customer-facing material: an 18K ring with diamonds is both GOLD and DIAMOND. */
  materials: string[];
  purity: string | null;
  gross_weight: number | null;
  net_weight: number | null;
  stone_weight: number | null;
  diamond_weight_ct: number | null;
  is_hallmarked: boolean;
  availability: 'IN_STORE' | 'ON_REQUEST';
  /** A tagged product (piece barcodes) with no piece left at a showroom counter. Shown as "unavailable". */
  sold_out: boolean;
  attributes: Array<AttributeDefinition & { value: string }>;
}

const text = (v: unknown): string => {
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  return /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!)$/i.test(s) ? '' : s; // Excel error cells
};

const positive = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(text(v) || NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const first = <T>(...values: Array<T | null | undefined>): T | null => values.find((v) => v !== null && v !== undefined) ?? null;

export function normalizeMetal(value: unknown): string | null {
  const v = text(value).toUpperCase();
  return ['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND'].find((m) => v === m || v === `${m}S`) ?? null;
}

/** "22 karat", "22kt", "22" -> "22K"; "925" -> "92.5". */
export function normalizePurity(value: unknown): string | null {
  const v = text(value).toUpperCase().replace(/\s+/g, '');
  if (!v) return null;
  const karat = /^(24|22|20|18|14|9)(K|KT|CT|KARAT|CARAT)?$/.exec(v);
  if (karat) return `${karat[1]}K`;
  if (v === '925' || v === 'SILVERORNAMENTS') return SILVER_ORNAMENTS;
  return v;
}

/** Reads a category's attribute list, dropping anything malformed. */
export function attributeSchema(raw: unknown): AttributeDefinition[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.flatMap((item: Loose) => {
    const key = text(item?.key);
    const label = text(item?.label);
    if (!ATTRIBUTE_KEY.test(key) || !label || seen.has(key)) return [];
    seen.add(key);
    const unit = text(item.unit);
    return [{ key, label, ...(unit ? { unit } : {}) }];
  });
}

function attributesOf(product: ProductForFacts, meta: Loose): ProductFacts['attributes'] {
  const values = (product.attributes && typeof product.attributes === 'object' ? product.attributes : {}) as Loose;
  return attributeSchema(product.category?.attribute_schema).flatMap((def) => {
    let value = text(values[def.key]);
    // The ERP sheet writes ring sizes as "12", "14 E" or "09 E"
    if (!value && def.key === 'ring_size') {
      const size = /^0?(\d{1,2}(?:\.5)?)\s*E?$/.exec(text(meta['Size']));
      if (size && Number(size[1]) > 0) value = size[1];
    }
    return value ? [{ ...def, value }] : [];
  });
}

const isStocked = (b: NonNullable<ProductForFacts['branches']>[number]) =>
  b.availability_status === 'ACTIVE' && (b.stock_quantity ?? 0) > 0 && b.branch?.status !== 'INACTIVE';
const isTagged = (piece: Loose) => Boolean(piece.barcode);
const isAtCounter = (piece: Loose) => isTagged(piece) && piece.current_status === 'COUNTER_AVAILABLE';
const allSold = (pieces: Loose[]) => pieces.length > 0 && pieces.every((p) => p.current_status === 'SOLD');

/** The showrooms where a customer finds the product today: the same rules as `availability` below. */
export function inStoreBranchIds(product: Pick<ProductForFacts, 'branches' | 'jewelleryPieces'>): string[] {
  const pieces = product.jewelleryPieces ?? [];
  const ids = pieces.some(isTagged)
    ? pieces.filter(isAtCounter).map((p) => p.current_branch_id)
    : allSold(pieces)
      ? []
      : (product.branches ?? []).filter(isStocked).map((b) => b.branch_id);
  return [...new Set(ids.filter((id): id is string => typeof id === 'string' && id !== ''))];
}

export function productFacts(product: ProductForFacts): ProductFacts {
  const meta = (product.metadata && typeof product.metadata === 'object' ? product.metadata : {}) as Loose;
  const components = product.components ?? [];
  const pieces = product.jewelleryPieces ?? [];
  const metalPart = components.find((c) => c.component_type === 'METAL' && normalizeMetal(c.material));
  const piece = pieces.find((p) => normalizeMetal(p.material));

  const item = text(meta['Item']).toUpperCase();
  const counter = text(meta['Cntr Name']).toUpperCase();
  const name = text(product.name).toUpperCase();
  const goldPurity = goldPurityFromText(product);

  const fromErp = (): string | null => {
    if (item.includes('PLATINUM')) return 'PLATINUM';
    if (counter.includes('SILVER') || item.startsWith('S.')) return 'SILVER';
    if (/\bSILVER\b/.test(name)) return 'SILVER';
    if (/\bPLATINUM\b/.test(name)) return 'PLATINUM';
    return goldPurity || /\bGOLD\b/.test(`${name} ${counter}`) ? 'GOLD' : null;
  };
  // A sheet column can say "Gold, Diamond"
  const listed = text(first(meta['Materials'], meta['Metal'])).split(/[,/+&]/).map(normalizeMetal).filter((m): m is string => Boolean(m));
  const metalOnly = listed.filter((m) => m !== 'DIAMOND');
  const primary =
    normalizeMetal(metalPart?.material) ??
    normalizeMetal(piece?.material) ??
    normalizeMetal(meta['Primary Metal']) ??
    metalOnly[0] ??
    (listed.length ? null : fromErp());

  const diamondCt = first(
    positive(components.find((c) => c.component_type === 'DIAMOND')?.weight),
    ...pieces.map((p) => positive(p.diamond_weight_ct)),
    positive(meta['Diamond Weight (ct)']),
    positive(meta['Di. Wt']),
  );
  const hasDiamond =
    diamondCt !== null ||
    listed.includes('DIAMOND') ||
    components.some((c) => c.component_type === 'DIAMOND' || normalizeMetal(c.material) === 'DIAMOND') ||
    item.startsWith('D.') ||
    // The name only counts when the sheet has no item type: a platinum ring is also named "Diamond Ring"
    (!item && /\bDIAMOND\b/.test(name));

  // FIXED says how the product is priced (a set price), not its purity
  const ownPurity = text(metalPart?.purity).toUpperCase() === 'FIXED' ? null : metalPart?.purity;
  const storedPurity = normalizePurity(first(ownPurity, piece?.purity as string | undefined, text(meta['Purity']) || null));
  const purity = storedPurity ?? (primary === 'GOLD' ? goldPurity : primary === 'SILVER' ? SILVER_ORNAMENTS : null);

  const declared = text(product.product_type).toUpperCase() as ProductType;
  const type: ProductType = PRODUCT_TYPES.includes(declared) ? declared : 'JEWELLERY';
  const isCoin = type === 'COIN' || product.category?.slug === COIN_CATEGORY;

  const net = first(
    positive(product.net_weight),
    ...pieces.map((p) => positive(p.actual_net_weight_gm) ?? positive(p.net_gold_weight_gm)),
    positive(meta['Net Weight (g)']),
    positive(meta['Net Wt']),
    positive(metalPart?.weight),
  );
  const gross = first(
    positive(product.gross_weight),
    ...pieces.map((p) => positive(p.actual_gross_weight_gm) ?? positive(p.gross_weight_gm)),
    positive(meta['Gross Weight (g)']),
    positive(meta['Gross Wt']),
  );
  const stocked = (product.branches ?? []).some(isStocked);
  const soldOut = allSold(pieces);
  // Tagged pieces decide stock: the design is available only while a piece sits at a showroom counter
  const tagged = pieces.some(isTagged);
  const atCounter = pieces.some(isAtCounter);
  const taggedSoldOut = tagged && !atCounter;

  return {
    product_type: isCoin ? 'COIN' : type,
    is_coin: isCoin,
    primary_metal: primary,
    materials: [...new Set([primary, ...metalOnly, hasDiamond ? 'DIAMOND' : null].filter((m): m is string => Boolean(m)))],
    purity,
    // A gross weight below the net weight is a typing mistake in the sheet, so it is not shown
    gross_weight: gross !== null && (net === null || gross >= net) ? gross : null,
    net_weight: net,
    stone_weight: first(...pieces.map((p) => positive(p.actual_stone_weight_gm) ?? positive(p.stone_weight_gm))),
    diamond_weight_ct: diamondCt,
    is_hallmarked:
      pieces.some((p) => Boolean(text(p.huid))) || /^[A-Z0-9]{6}(\s*,\s*[A-Z0-9]{6})*$/.test(text(meta['HUID']).toUpperCase()),
    availability: tagged ? (atCounter ? 'IN_STORE' : 'ON_REQUEST') : stocked && !soldOut ? 'IN_STORE' : 'ON_REQUEST',
    sold_out: taggedSoldOut,
    attributes: attributesOf(product, meta),
  };
}
