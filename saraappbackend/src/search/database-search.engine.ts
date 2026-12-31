import {
  FACET_GROUPS,
  SYNONYM_GROUPS,
  type EngineResult,
  type FacetCounts,
  type SearchDocument,
  type SearchEngine,
  type SearchFilters,
  type SearchOptions,
} from './search.types';

const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9.]+/).filter(Boolean);

/** True when the words differ by at most one insertion, deletion, replacement or swap of two neighbours. */
export function withinOneTypo(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

const SYNONYMS = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  const singles = group.filter((w) => !w.includes(' '));
  singles.forEach((w) => SYNONYMS.set(w, singles));
}

/** Relevance of a document for the query words, or 0 when a word is not found at all. */
function score(doc: SearchDocument, query: string[]): number {
  const fields: Array<[number, string[]]> = [
    [8, [...words(doc.name), ...words(doc.sku), doc.sku.toLowerCase()]],
    [6, words([...doc.keywords, ...doc.terms].join(' '))],
    [5, words([doc.category_name, doc.collection_name, doc.brand, ...Object.values(doc.attributes)].filter(Boolean).join(' '))],
    [1, words(doc.description)],
  ];
  let total = 0;
  for (const word of query) {
    const options = SYNONYMS.get(word) ?? [word];
    // Codes, purities and short words must match exactly: "18k" is never "22k"
    const allowTypo = word.length >= 5 && !/\d/.test(word);
    let best = 0;
    for (const [weight, list] of fields) {
      if (weight <= best) break;
      if (list.includes(word)) best = weight;
      else if (options.some((o) => list.includes(o))) best = Math.max(best, weight * 0.9);
      else if (list.some((w) => w.startsWith(word))) best = Math.max(best, weight * 0.8);
      else if (allowTypo && weight > 1 && list.some((w) => options.some((o) => withinOneTypo(o, w)))) best = Math.max(best, weight * 0.5);
    }
    if (!best) return 0;
    total += best;
  }
  return total;
}

const has = (selected: string[] | undefined, value: string | null) => !selected?.length || (value !== null && selected.includes(value));

/** A product without the number is left out as soon as a limit is set. */
const between = (value: number | null, min?: number, max?: number) =>
  (min === undefined && max === undefined) || (value !== null && value >= (min ?? -Infinity) && value <= (max ?? Infinity));

/** Same rules as search-filter.util.ts, for documents held in memory. */
export function matches(doc: SearchDocument, f: SearchFilters, except?: string): boolean {
  if (!doc.is_visible) return false;
  if ((f.metals?.length || f.purities?.length) && doc.is_coin) return false;
  if (except !== 'category_id' && f.categoryIds?.length && !doc.category_ids.some((id) => f.categoryIds!.includes(id))) return false;
  if (!has(f.collectionIds, doc.collection_id)) return false;
  if (except !== 'searchable_materials' && f.metals?.length && !doc.searchable_materials.some((m) => f.metals!.includes(m))) return false;
  if (except !== 'purity' && !has(f.purities, doc.purity)) return false;
  if (except !== 'brand' && !has(f.brands, doc.brand)) return false;
  if (except !== 'availability' && !has(f.availability, doc.availability)) return false;
  if (except !== 'branch_ids' && f.branchIds?.length && !doc.branch_ids.some((id) => f.branchIds!.includes(id))) return false;
  if (except !== 'price' && !between(doc.price, f.minPrice, f.maxPrice)) return false;
  if (except !== 'net_weight' && !between(doc.net_weight, f.minWeight, f.maxWeight)) return false;
  return Object.entries(f.attributes ?? {}).every(
    ([key, values]) => except === `attributes.${key}` || has(values, doc.attributes[key] ?? null),
  );
}

type Scored = { doc: SearchDocument; score: number };
const newest = (a: Scored, b: Scored) => b.doc.created_at - a.doc.created_at || a.doc.id.localeCompare(b.doc.id);
/** Products without a price go last in both directions. */
const byPrice = (dir: 1 | -1) => (a: Scored, b: Scored) =>
  a.doc.price === null || b.doc.price === null
    ? Number(a.doc.price === null) - Number(b.doc.price === null) || newest(a, b)
    : dir * (a.doc.price - b.doc.price) || newest(a, b);

const ORDER: Record<SearchOptions['sort'], (a: Scored, b: Scored) => number> = {
  relevance: (a, b) => b.score - a.score || newest(a, b),
  newest,
  featured: (a, b) => Number(b.doc.is_featured) - Number(a.doc.is_featured) || newest(a, b),
  name_asc: (a, b) => a.doc.name.localeCompare(b.doc.name) || newest(a, b),
  price_asc: byPrice(1),
  price_desc: byPrice(-1),
};

/**
 * Search over the catalogue read from the database. Used while Meilisearch is not configured or cannot be
 * reached, with the same filters, visibility rules and counts. Good for a few thousand products.
 */
export class DatabaseSearchEngine implements SearchEngine {
  constructor(private readonly documents: () => Promise<SearchDocument[]>) {}

  async search(filters: SearchFilters, options: SearchOptions): Promise<EngineResult> {
    const query = words(filters.q ?? '');
    const found: Scored[] = (await this.documents())
      .map((doc) => ({ doc, score: query.length ? score(doc, query) : 1 }))
      .filter((s) => s.score > 0);

    const result = found.filter((s) => matches(s.doc, filters)).sort(ORDER[options.sort]);
    const facets: FacetCounts = {};
    const groups = [...FACET_GROUPS, ...options.attributeKeys.map((k) => `attributes.${k}`)];
    for (const group of groups) {
      const counts: Record<string, number> = {};
      for (const { doc } of found) {
        if (!matches(doc, filters, group)) continue;
        for (const value of facetValues(doc, group)) counts[value] = (counts[value] ?? 0) + 1;
      }
      facets[group] = counts;
    }
    // The lowest and highest number of the list, whatever limits are chosen for it
    const range = (field: 'price' | 'net_weight') => {
      const numbers = found.filter((s) => matches(s.doc, filters, field)).flatMap((s) => s.doc[field] ?? []);
      return numbers.length ? { min: Math.min(...numbers), max: Math.max(...numbers) } : null;
    };
    const start = (options.page - 1) * options.pageSize;
    return {
      items: result.slice(start, start + options.pageSize).map((s) => s.doc),
      total: result.length,
      facets,
      price: range('price'),
      weight: range('net_weight'),
    };
  }
}

function facetValues(doc: SearchDocument, group: string): string[] {
  if (group === 'searchable_materials' || group === 'branch_ids') return doc[group];
  const value = group.startsWith('attributes.')
    ? doc.attributes[group.slice('attributes.'.length)]
    : (doc[group as 'category_id' | 'purity' | 'brand' | 'availability'] ?? undefined);
  return value ? [value] : [];
}
