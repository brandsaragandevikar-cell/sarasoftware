import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DatabaseSearchEngine } from './database-search.engine';
import { attributeSchema, GOLD_PURITIES, SILVER_ORNAMENTS, type AttributeDefinition } from './product-facts.util';
import { SearchIndexService } from './search-index.service';
import { METALS, type EngineResult, type SearchDocument, type SearchFilters, type SearchOptions } from './search.types';
import type { SearchProductsQueryDto } from './dto/search-query.dto';

type Taxonomy = {
  categories: Array<{ id: string; slug: string; name: string; parent_id: string | null; attributes: AttributeDefinition[] }>;
  collections: Array<{ id: string; slug: string; name: string }>;
  branches: Array<{ id: string; code: string; name: string }>;
};
export type FacetValue = { value: string; label: string; count: number };
export type Facet = { key: string; label: string; values: FacetValue[] };

const TAXONOMY_CACHE_MS = 30_000;
/** After a failure, search goes straight to the database for this long instead of waiting for a timeout each time. */
const MEILISEARCH_PAUSE_MS = 30_000;
const METAL_LABELS: Record<string, string> = { GOLD: 'Gold', SILVER: 'Silver', PLATINUM: 'Platinum', DIAMOND: 'Diamond' };
const AVAILABILITY_LABELS: Record<string, string> = { IN_STORE: 'Available in store', ON_REQUEST: 'On request' };

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly database = new DatabaseSearchEngine(() => this.index.documents());
  private meilisearchPausedUntil = 0;
  private taxonomyCache: { value: Promise<Taxonomy>; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly index: SearchIndexService,
  ) {}

  async searchProducts(query: SearchProductsQueryDto) {
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new BadRequestException('minPrice cannot be higher than maxPrice');
    }
    if (query.minWeight !== undefined && query.maxWeight !== undefined && query.minWeight > query.maxWeight) {
      throw new BadRequestException('minWeight cannot be higher than maxWeight');
    }
    const taxonomy = await this.taxonomy();
    const definitions = this.attributeDefinitions(taxonomy, query);
    const filters = this.toFilters(query, taxonomy);
    const options: SearchOptions = {
      sort: query.sort ?? (query.q ? 'relevance' : 'newest'),
      page: query.page,
      pageSize: query.pageSize,
      attributeKeys: definitions.map((d) => d.key),
    };
    const { engine, result } = await this.run(filters, options);
    return {
      items: result.items.map(publicItem),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(result.total / query.pageSize)),
      sort: options.sort,
      facets: this.facets(result, taxonomy, definitions),
      branches: this.branchCounts(result, taxonomy, filters),
      price: result.price,
      weight: result.weight,
      engine,
    };
  }

  /** Suggestions while typing: matching products and categories. */
  async suggest(q: string) {
    if (q.length < 2) return { products: [], categories: [] };
    const taxonomy = await this.taxonomy();
    const { result } = await this.run({ q }, { sort: 'relevance', page: 1, pageSize: 6, attributeKeys: [] });
    const counts = result.facets.category_id ?? {};
    const term = q.toLowerCase();
    // Categories whose name is being typed come first, then the ones most results are in
    const categories = taxonomy.categories
      .filter((c) => counts[c.id])
      .map((c) => ({ name: c.name, slug: c.slug, count: counts[c.id], named: c.name.toLowerCase().includes(term) }))
      .sort((a, b) => Number(b.named) - Number(a.named) || b.count - a.count)
      .slice(0, 3)
      .map(({ name, slug, count }) => ({ name, slug, count }));
    return { products: result.items.map(publicItem), categories };
  }

  private async run(filters: SearchFilters, options: SearchOptions): Promise<{ engine: string; result: EngineResult }> {
    if (this.index.engine && this.index.ready && Date.now() >= this.meilisearchPausedUntil) {
      try {
        return { engine: 'meilisearch', result: await this.index.engine.search(filters, options) };
      } catch (err) {
        this.meilisearchPausedUntil = Date.now() + MEILISEARCH_PAUSE_MS;
        this.logger.warn(`Meilisearch did not answer, using database search: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    try {
      return { engine: 'database', result: await this.database.search(filters, options) };
    } catch (err) {
      this.logger.error(`Product search failed: ${err instanceof Error ? err.message : String(err)}`);
      throw new ServiceUnavailableException('Search is not available right now. Please try again in a moment.');
    }
  }

  private taxonomy(): Promise<Taxonomy> {
    if (!this.taxonomyCache || Date.now() - this.taxonomyCache.at > TAXONOMY_CACHE_MS) {
      const value = this.loadTaxonomy();
      const entry = { value, at: Date.now() };
      this.taxonomyCache = entry;
      value.catch(() => {
        if (this.taxonomyCache === entry) this.taxonomyCache = null;
      });
    }
    return this.taxonomyCache.value;
  }

  private async loadTaxonomy(): Promise<Taxonomy> {
    const order = [{ sort_order: 'asc' as const }, { name: 'asc' as const }];
    const [categories, collections, branches] = await Promise.all([
      this.prisma.category.findMany({
        where: { status: Status.ACTIVE },
        orderBy: order,
        select: { id: true, slug: true, name: true, parent_id: true, attribute_schema: true },
      }),
      this.prisma.collection.findMany({ where: { status: Status.ACTIVE }, orderBy: order, select: { id: true, slug: true, name: true } }),
      this.prisma.branch.findMany({ where: { status: Status.ACTIVE }, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true } }),
    ]);
    return {
      categories: categories.map(({ attribute_schema, ...c }) => ({ ...c, attributes: attributeSchema(attribute_schema) })),
      collections,
      branches,
    };
  }

  private resolve(list: Array<{ id: string; slug: string }>, wanted: string[] | undefined, what: string): string[] | undefined {
    return wanted?.map((w) => {
      const found = list.find((c) => c.id === w || c.slug === w);
      if (!found) throw new BadRequestException(`Unknown ${what} '${w}'`);
      return found.id;
    });
  }

  private resolveBranches(taxonomy: Taxonomy, wanted: string[] | undefined): string[] | undefined {
    return wanted?.map((w) => {
      const found = taxonomy.branches.find((b) => b.id === w || b.code.toLowerCase() === w.toLowerCase());
      if (!found) throw new BadRequestException(`Unknown branch '${w}'`);
      return found.id;
    });
  }

  private toFilters(query: SearchProductsQueryDto, taxonomy: Taxonomy): SearchFilters {
    const known = new Set(taxonomy.categories.flatMap((c) => c.attributes.map((a) => a.key)));
    const attributes: Record<string, string[]> = {};
    for (const entry of query.attributes ?? []) {
      const key = entry.slice(0, entry.indexOf(':'));
      if (!known.has(key)) throw new BadRequestException(`Unknown attribute '${key}'`);
      (attributes[key] ??= []).push(entry.slice(key.length + 1));
    }
    return {
      q: query.q || undefined,
      categoryIds: this.resolve(taxonomy.categories, query.subcategory ?? query.category, 'category'),
      collectionIds: this.resolve(taxonomy.collections, query.collection, 'collection'),
      metals: query.metal,
      purities: query.purity,
      brands: query.brand,
      availability: query.availability,
      branchIds: this.resolveBranches(taxonomy, query.branch),
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minWeight: query.minWeight,
      maxWeight: query.maxWeight,
      attributes,
    };
  }

  /** Attribute filters belong to a category, so they appear once a category is chosen. */
  private attributeDefinitions(taxonomy: Taxonomy, query: SearchProductsQueryDto): AttributeDefinition[] {
    const chosen = query.subcategory ?? query.category ?? [];
    const asked = new Set((query.attributes ?? []).map((a) => a.slice(0, a.indexOf(':'))));
    const byKey = new Map<string, AttributeDefinition>();
    for (const c of taxonomy.categories) {
      const inScope = chosen.includes(c.id) || chosen.includes(c.slug);
      for (const a of c.attributes) if ((inScope || asked.has(a.key)) && !byKey.has(a.key)) byKey.set(a.key, a);
    }
    return [...byKey.values()];
  }

  /**
   * Products in stock per branch. Beside `facets`, not in it: a website or app from before this filter cannot show
   * a facet it does not know. A chosen branch stays in the list without products, so its name can be shown.
   */
  private branchCounts(result: EngineResult, taxonomy: Taxonomy, filters: SearchFilters): FacetValue[] {
    return taxonomy.branches.flatMap((b) => {
      const count = result.facets.branch_ids?.[b.id] ?? 0;
      return count || filters.branchIds?.includes(b.id) ? [{ value: b.code, label: b.name, count }] : [];
    });
  }

  private facets(result: EngineResult, taxonomy: Taxonomy, definitions: AttributeDefinition[]): Facet[] {
    const values = (group: string, order: readonly string[], label: (v: string) => string): FacetValue[] =>
      order.flatMap((v) => {
        const count = result.facets[group]?.[v];
        return count ? [{ value: v, label: label(v), count }] : [];
      });
    const keys = (group: string) =>
      Object.keys(result.facets[group] ?? {}).sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }));
    const category = new Map(taxonomy.categories.map((c) => [c.id, c]));

    const facets: Facet[] = [
      {
        key: 'category',
        label: 'Category',
        // Links use the slug; counts come by id
        values: values('category_id', [...category.keys()], (id) => category.get(id)!.name).map((v) => ({ ...v, value: category.get(v.value)!.slug })),
      },
      { key: 'metal', label: 'Metal', values: values('searchable_materials', METALS, (v) => METAL_LABELS[v]) },
      {
        key: 'purity',
        label: 'Purity',
        values: values('purity', [...GOLD_PURITIES, SILVER_ORNAMENTS], (v) => (v === SILVER_ORNAMENTS ? 'Silver Ornaments' : v)),
      },
      ...definitions.map((d) => ({
        key: `attributes.${d.key}`,
        label: d.label,
        values: values(`attributes.${d.key}`, keys(`attributes.${d.key}`), (v) => (d.unit ? `${v} ${d.unit}` : v)),
      })),
      { key: 'brand', label: 'Brand', values: values('brand', keys('brand'), (v) => v) },
      { key: 'availability', label: 'Availability', values: values('availability', Object.keys(AVAILABILITY_LABELS), (v) => AVAILABILITY_LABELS[v]) },
    ];
    return facets.filter((f) => f.values.length > 0);
  }
}

/** The fields a result card needs; nothing else leaves the server. */
function publicItem(d: SearchDocument) {
  return {
    id: d.id,
    slug: d.slug,
    sku: d.sku,
    name: d.name,
    images: d.images,
    metal: d.primary_metal,
    materials: d.searchable_materials,
    purity: d.purity_label,
    gross_weight: d.gross_weight,
    net_weight: d.net_weight,
    price: d.price,
    availability: d.availability,
    sold_out: d.sold_out,
    is_featured: d.is_featured,
    created_at: new Date(d.created_at).toISOString(),
    category: d.category_slug ? { name: d.category_name, slug: d.category_slug } : null,
    collection: d.collection_slug ? { name: d.collection_name, slug: d.collection_slug } : null,
  };
}
