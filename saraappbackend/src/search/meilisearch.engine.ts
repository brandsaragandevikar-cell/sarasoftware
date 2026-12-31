import { Meilisearch, type Settings, type Task } from 'meilisearch';
import { buildFilter } from './search-filter.util';
import {
  FACET_GROUPS,
  PURITIES,
  SYNONYM_GROUPS,
  type EngineResult,
  type FacetCounts,
  type SearchDocument,
  type SearchEngine,
  type SearchFilters,
  type SearchOptions,
} from './search.types';

const SORT: Record<SearchOptions['sort'], string[] | undefined> = {
  relevance: undefined,
  newest: ['created_at:desc'],
  featured: ['is_featured:desc', 'created_at:desc'],
  name_asc: ['name:asc'],
  price_asc: ['price:asc'],
  price_desc: ['price:desc'],
};

/** Highest number of results that can be counted and paged through. */
const MAX_RESULTS = 20_000;

export const INDEX_SETTINGS: Settings = {
  // Order matters: a match in the name ranks above one in the description
  searchableAttributes: ['name', 'sku', 'keywords', 'terms', 'category_name', 'collection_name', 'brand', 'attributes', 'description'],
  filterableAttributes: [
    'category_id',
    'category_ids',
    'collection_id',
    'searchable_materials',
    'primary_metal',
    'purity',
    'brand',
    'price',
    'net_weight',
    'availability',
    'branch_ids',
    'product_type',
    'is_coin',
    'is_visible',
    'is_featured',
    // Covers every "attributes.<key>", so a new CMS attribute needs no settings change
    'attributes',
  ],
  sortableAttributes: ['price', 'created_at', 'is_featured', 'name'],
  typoTolerance: {
    enabled: true,
    minWordSizeForTypos: { oneTypo: 5, twoTypos: 9 },
    disableOnAttributes: ['sku'],
    disableOnWords: [...PURITIES],
  },
  synonyms: Object.fromEntries(SYNONYM_GROUPS.flatMap((g) => g.map((w) => [w, g.filter((x) => x !== w)]))),
  pagination: { maxTotalHits: MAX_RESULTS },
  faceting: { maxValuesPerFacet: 300 },
};

function assertDone(task: Task, what: string) {
  if (task.status !== 'succeeded') throw new Error(`${what} ${task.status}: ${task.error?.message ?? 'no details'}`);
}

export class MeilisearchEngine implements SearchEngine {
  private readonly client: Meilisearch;

  constructor(
    host: string,
    apiKey: string | undefined,
    readonly index: string,
  ) {
    this.client = new Meilisearch({ host, apiKey, timeout: 5000 });
  }

  async search(filters: SearchFilters, options: SearchOptions): Promise<EngineResult> {
    const groups = [...FACET_GROUPS, ...options.attributeKeys.map((k) => `attributes.${k}`)];
    const selected = (group: string) => buildFilter(filters, group).length !== buildFilter(filters).length;
    const own = groups.filter(selected);
    const q = filters.q ?? '';
    const base = { indexUid: this.index, q, matchingStrategy: 'all' as const };
    const countOnly = (group: string) => ({ ...base, filter: buildFilter(filters, group), facets: [group], page: 1, hitsPerPage: 0 });

    const queries = [
      {
        ...base,
        filter: buildFilter(filters),
        sort: SORT[options.sort],
        facets: [...groups, 'price'],
        page: options.page,
        hitsPerPage: options.pageSize,
      },
      // Counts of a group with a selection ignore that selection, see buildFilter()
      ...own.map(countOnly),
      countOnly('price'),
      countOnly('net_weight'),
    ];
    const { results } = await this.client.multiSearch<{ queries: typeof queries }, SearchDocument>({ queries });
    const [main, ...counts] = results as unknown as Array<{
      hits: SearchDocument[];
      totalHits?: number;
      facetDistribution?: FacetCounts;
      facetStats?: Record<string, { min: number; max: number }>;
    }>;
    const facets: FacetCounts = {};
    for (const group of groups) {
      const source = own.includes(group) ? counts[own.indexOf(group)] : main;
      facets[group] = source.facetDistribution?.[group] ?? {};
    }
    const range = (field: string, position: number) => {
      const stats = counts[own.length + position]?.facetStats?.[field];
      return stats ? { min: stats.min, max: stats.max } : null;
    };
    return { items: main.hits, total: main.totalHits ?? 0, facets, price: range('price', 0), weight: range('net_weight', 1) };
  }

  /** Number of products in the live index, or null when it has not been built yet. */
  async count(): Promise<number | null> {
    const stats = await this.client.getStats();
    return stats.indexes[this.index]?.numberOfDocuments ?? null;
  }

  async upsert(documents: SearchDocument[]) {
    if (documents.length) assertDone(await this.client.index(this.index).addDocuments(documents).waitTask({ timeout: 60_000 }), 'Index update');
  }

  async remove(ids: string[]) {
    if (ids.length) assertDone(await this.client.index(this.index).deleteDocuments(ids).waitTask({ timeout: 60_000 }), 'Index removal');
  }

  /**
   * Full rebuild without downtime: fills a second index, checks it and swaps the two. Customers keep searching the
   * old index until then, and it stays available as "<index>_next" until the next rebuild.
   */
  async rebuild(documents: SearchDocument[]): Promise<number> {
    const next = `${this.index}_next`;
    const wait = { timeout: 180_000 };
    await this.client.deleteIndexIfExists(next);
    assertDone(await this.client.createIndex(next, { primaryKey: 'id' }).waitTask(wait), 'Creating the new index');
    const index = this.client.index(next);
    assertDone(await index.updateSettings(INDEX_SETTINGS).waitTask(wait), 'Index settings');
    for (let i = 0; i < documents.length; i += 500) {
      assertDone(await index.addDocuments(documents.slice(i, i + 500)).waitTask(wait), 'Filling the new index');
    }
    const indexed = (await this.client.getStats()).indexes[next]?.numberOfDocuments ?? 0;
    if (indexed !== documents.length) throw new Error(`The new index has ${indexed} of ${documents.length} products; the old one stays in use`);
    if ((await this.count()) === null) {
      assertDone(await this.client.createIndex(this.index, { primaryKey: 'id' }).waitTask(wait), 'Creating the index');
    }
    assertDone(await this.client.swapIndexes([{ indexes: [this.index, next] }]).waitTask(wait), 'Switching to the new index');
    return indexed;
  }
}
