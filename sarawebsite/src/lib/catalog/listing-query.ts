/**
 * The filters of a product list, as they are in the page address:
 *   /search?q=ring&metal=gold&purity=22k,18k&attributes=ring_size:12&minPrice=20000&sort=price_asc&page=2
 * Plain functions without imports, so the page, the links and the tests share one definition.
 */
export type ListingQuery = {
  q?: string;
  category: string[];
  metal: string[];
  purity: string[];
  brand: string[];
  availability: string[];
  /** Branch codes in small letters, e.g. "dan" */
  branch: string[];
  /** "key:value" pairs, e.g. "ring_size:12" */
  attributes: string[];
  minPrice?: number;
  maxPrice?: number;
  /** Net weight in grams */
  minWeight?: number;
  maxWeight?: number;
  sort?: SortValue;
  page: number;
};

export const SORTS = [
  { value: 'relevance', label: 'Best match' },
  { value: 'newest', label: 'Newest first' },
  { value: 'featured', label: 'Featured' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name_asc', label: 'Name A–Z' },
] as const;
export type SortValue = (typeof SORTS)[number]['value'];

const METALS = ['gold', 'silver', 'platinum', 'diamond'];
const PURITIES = ['24k', '22k', '20k', '18k', '14k', '9k', '92.5'];
const AVAILABILITY = ['in_store', 'on_request'];
const ATTRIBUTE = /^[a-z][a-z0-9_]{0,39}:[^\r\n]{1,80}$/;

type Raw = Record<string, string | string[] | undefined>;
/** Multi-value filters. Brands and attributes can contain commas, so those repeat the parameter instead. */
export type ListFilter = 'category' | 'metal' | 'purity' | 'brand' | 'availability' | 'branch' | 'attributes';

const all = (value: string | string[] | undefined): string[] =>
  (Array.isArray(value) ? value : value === undefined ? [] : [value]).map((v) => v.trim()).filter(Boolean);
const unique = (values: string[]) => [...new Set(values)].slice(0, 20);
const split = (value: string | string[] | undefined) => unique(all(value).flatMap((v) => v.split(',')).map((v) => v.trim().toLowerCase()).filter(Boolean));

function amount(value: string | string[] | undefined, highest: number): number | undefined {
  const raw = all(value)[0]?.replace(/[,₹\s]/g, '');
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= highest ? n : undefined;
}

type Limits = [lowest?: number, highest?: number];
const inOrder = ([min, max]: Limits): Limits => (min !== undefined && max !== undefined && min > max ? [max, min] : [min, max]);

/** Whole rupees */
const price = (value: string | string[] | undefined) => {
  const n = amount(value, 1_000_000_000);
  return n === undefined ? undefined : Math.round(n);
};
/** Grams, as exact as the scales in the shop */
const weight = (value: string | string[] | undefined) => {
  const n = amount(value, 100_000);
  return n === undefined ? undefined : Math.round(n * 1000) / 1000;
};

/**
 * Reads the address. Unknown or malformed values are ignored, so an old or mistyped link still shows products.
 * With `prices` false, price limits and price sorting are ignored too: they would reveal prices the site does not publish.
 */
export function parseListingQuery(raw: Raw, prices = true): ListingQuery {
  const [minPrice, maxPrice] = inOrder(prices ? [price(raw.minPrice), price(raw.maxPrice)] : []);
  const [minWeight, maxWeight] = inOrder([weight(raw.minWeight), weight(raw.maxWeight)]);
  const sort = all(raw.sort)[0];
  return {
    q: all(raw.q)[0]?.slice(0, 60) || undefined,
    category: split(raw.category).filter((c) => /^[\w&-]{1,80}$/.test(c)),
    metal: split(raw.metal).filter((m) => METALS.includes(m)),
    purity: split(raw.purity).filter((p) => PURITIES.includes(p)),
    brand: unique(all(raw.brand).map((b) => b.slice(0, 80))),
    availability: split(raw.availability).filter((a) => AVAILABILITY.includes(a)),
    branch: split(raw.branch).filter((b) => /^[\w&-]{1,80}$/.test(b)),
    attributes: unique(all(raw.attributes).filter((a) => ATTRIBUTE.test(a))),
    minPrice,
    maxPrice,
    minWeight,
    maxWeight,
    sort: SORTS.find((s) => s.value === sort && (prices || !s.value.startsWith('price')))?.value,
    page: Math.max(1, Math.min(500, parseInt(all(raw.page)[0] ?? '1', 10) || 1)),
  };
}

/** The address for a set of filters, without defaults and empty values. */
export function listingHref(basePath: string, query: ListingQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  for (const key of ['category', 'metal', 'purity', 'availability', 'branch'] as const) if (query[key].length) params.set(key, query[key].join(','));
  for (const key of ['brand', 'attributes'] as const) query[key].forEach((v) => params.append(key, v));
  for (const key of ['minPrice', 'maxPrice', 'minWeight', 'maxWeight'] as const) if (query[key] !== undefined) params.set(key, String(query[key]));
  if (query.sort && query.sort !== defaultSort(query)) params.set('sort', query.sort);
  if (query.page > 1) params.set('page', String(query.page));
  const text = params.toString().replace(/%2C/g, ',').replace(/%3A/g, ':');
  return text ? `${basePath}?${text}` : basePath;
}

export const defaultSort = (query: Pick<ListingQuery, 'q'>): SortValue => (query.q ? 'relevance' : 'newest');

/** Adds or removes one value. Any change of filters starts again at page 1. */
export function toggleFilter(query: ListingQuery, key: ListFilter, value: string): ListingQuery {
  const same = (v: string) => v.toLowerCase() === value.toLowerCase();
  const has = query[key].some(same);
  return { ...query, page: 1, [key]: has ? query[key].filter((v) => !same(v)) : [...query[key], value] };
}

export const clearFilters = (query: ListingQuery): ListingQuery => ({ ...parseListingQuery({}), q: query.q, sort: query.sort });

export function hasFilters(query: ListingQuery): boolean {
  return (
    [query.category, query.metal, query.purity, query.brand, query.availability, query.branch, query.attributes].some((v) => v.length > 0) ||
    [query.minPrice, query.maxPrice, query.minWeight, query.maxWeight].some((v) => v !== undefined)
  );
}
