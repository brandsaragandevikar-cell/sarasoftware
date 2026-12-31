import 'server-only';
import { cache } from 'react';
import type {
  Category,
  Collection,
  Facet,
  FacetValue,
  Paginated,
  ProductDetail,
  ProductFilters,
  ProductSections,
  ProductSummary,
  SearchResult,
} from '@/types';
import type { ListingQuery } from '@/lib/catalog/listing-query';
import { site } from '@/config/site';
import { branchFacet, mergeCategoryFacet } from '@/lib/catalog/facets';
import { allPages } from './all-pages';
import { absoluteMediaUrl, apiGet, apiGetWithStatus, asList, unwrapData } from './client';
import { canonicalCategory, findMergedCategory, mergeCategories } from '@/lib/catalog/merged-categories';
import { sameCode } from '@/lib/content/old-shop';
import { num, str, titleCase } from '@/lib/utils/format';

type Raw = Record<string, unknown>;

const NEW_ARRIVAL_DAYS = 45;

/* ---------- mappers (whitelist only safe fields) ---------- */

function mapCategory(raw: Raw): Category | null {
  const slug = str(raw.slug);
  const name = str(raw.name);
  if (!slug || !name || (raw.status && raw.status !== 'ACTIVE')) return null;
  const count = raw.visible_product_count ?? (raw._count as Raw | undefined)?.products;
  return {
    id: String(raw.id),
    parentId: str(raw.parent_id),
    name,
    slug,
    description: str(raw.description),
    // The CMS image, otherwise a photo of one of its products
    image: absoluteMediaUrl(str(raw.image_url) ?? str(raw.cover_image_url)),
    productCount: num(count),
  };
}

function mapCollection(raw: Raw): Collection | null {
  const slug = str(raw.slug);
  const name = str(raw.name);
  if (!slug || !name || (raw.status && raw.status !== 'ACTIVE')) return null;
  return {
    id: String(raw.id),
    name,
    slug,
    description: str(raw.description),
    image: absoluteMediaUrl(str(raw.image_url) ?? str(raw.cover_image_url)),
  };
}

function metalOf(raw: Raw): { metal?: string; purity?: string; hasDiamond: boolean } {
  // The backend works these out from components, stock pieces or the imported sheet
  const facts = raw.facts as Raw | undefined;
  if (facts) {
    return {
      metal: titleCase(str(facts.primary_metal)),
      purity: str(facts.purity),
      hasDiamond: Array.isArray(facts.materials) && facts.materials.includes('DIAMOND'),
    };
  }
  const components = Array.isArray(raw.components) ? (raw.components as Raw[]) : [];
  const pieces = Array.isArray(raw.jewelleryPieces) ? (raw.jewelleryPieces as Raw[]) : [];
  const metalComp = components.find((c) => c.component_type === 'METAL' && str(c.material));
  const piece = pieces.find((p) => str(p.material));
  const material = str(metalComp?.material) ?? str(piece?.material);
  const purity = str(metalComp?.purity) ?? str(piece?.purity);
  const hasDiamond =
    components.some((c) => c.component_type === 'DIAMOND' || String(c.material ?? '').toUpperCase() === 'DIAMOND') ||
    pieces.some((p) => (num(p.diamond_weight_ct) ?? 0) > 0);
  return { metal: titleCase(material), purity: purity?.toUpperCase(), hasDiamond };
}

function mapImages(raw: Raw, name: string) {
  const images = Array.isArray(raw.images) ? (raw.images as Raw[]) : [];
  const sorted = [...images].sort((a, b) => Number(b.is_primary === true) - Number(a.is_primary === true));
  return sorted
    .map((img) => ({ url: absoluteMediaUrl(str(img.image_url)) ?? '', alt: str(img.alt_text) ?? name }))
    .filter((img) => img.url);
}

function mapProductSummary(raw: Raw): ProductSummary | null {
  const name = str(raw.name);
  const slug = str(raw.slug);
  if (!name || !slug) return null;
  const { metal, purity } = metalOf(raw);
  const facts = (raw.facts ?? raw) as Raw;
  const category = raw.category as Raw | null | undefined;
  const collection = raw.collection as Raw | null | undefined;
  const created = str(raw.created_at);
  const isNew = created ? Date.now() - new Date(created).getTime() < NEW_ARRIVAL_DAYS * 86_400_000 : false;
  return {
    id: String(raw.id),
    name,
    slug,
    sku: str(raw.sku) ?? '',
    images: mapImages(raw, name),
    metal,
    purity,
    grossWeight: num(facts.gross_weight) ?? undefined,
    netWeight: num(facts.net_weight) ?? undefined,
    isFeatured: raw.is_featured === true,
    soldOut: facts.sold_out === true,
    isNew,
    category: category && str(category.slug) ? canonicalCategory({ name: String(category.name), slug: String(category.slug) }) : undefined,
    collection:
      collection && str(collection.slug) ? { name: String(collection.name), slug: String(collection.slug) } : undefined,
  };
}

function mapProductDetail(raw: Raw): ProductDetail | null {
  const summary = mapProductSummary(raw);
  if (!summary) return null;
  const pieces = Array.isArray(raw.jewelleryPieces) ? (raw.jewelleryPieces as Raw[]) : [];
  const branchLinks = Array.isArray(raw.branches) ? (raw.branches as Raw[]) : [];
  const { hasDiamond } = metalOf(raw);
  const facts = raw.facts as Raw | undefined;
  const diamondCt = num(facts?.diamond_weight_ct) ?? pieces.map((p) => num(p.diamond_weight_ct) ?? 0).find((v) => v > 0);
  const stone = num(facts?.stone_weight) ?? pieces.map((p) => num(p.actual_stone_weight_gm) ?? num(p.stone_weight_gm) ?? 0).find((v) => v > 0);
  const attributes = Array.isArray(facts?.attributes) ? (facts.attributes as Raw[]) : [];
  return {
    ...summary,
    description: str(raw.description),
    shortDescription: str(raw.short_description),
    hasDiamond,
    diamondWeightCt: diamondCt,
    stoneWeight: stone,
    isHallmarked: facts ? facts.is_hallmarked === true : pieces.some((p) => Boolean(str(p.huid))),
    brand: str(raw.brand),
    attributes: attributes.flatMap((a) => {
      const [label, value, unit] = [str(a.label), str(a.value), str(a.unit)];
      return label && value ? [{ label, value: unit ? `${value} ${unit}` : value }] : [];
    }),
    branches: branchLinks
      .filter((b) => {
        const branch = b.branch as Raw | undefined;
        return b.availability_status === 'ACTIVE' && Boolean(branch?.name) && branch?.status !== 'INACTIVE';
      })
      .map((b) => ({ name: String((b.branch as Raw).name), city: str((b.branch as Raw).city) })),
  };
}

/* ---------- services ---------- */

export const getCategories = cache(async (): Promise<Category[]> => {
  const payload = await apiGet('/categories', { tags: ['categories'] });
  const categories = asList(payload)
    .map(mapCategory)
    .filter((c): c is Category => c !== null);
  return mergeCategories(categories);
});

/** Categories with at least one product a customer can see, or with a sub-category that has one. */
export const getStockedCategories = cache(async (): Promise<Category[]> => {
  const categories = await getCategories();
  const stocked = (c: Category) => c.productCount === undefined || c.productCount > 0;
  return categories.filter((c) => stocked(c) || categories.some((child) => child.parentId === c.id && stocked(child)));
});

export const getCategory = cache(async (slug: string): Promise<Category | null> => {
  const merged = findMergedCategory(slug);
  if (merged) return (await getCategories()).find((c) => c.slug === merged.slug) ?? null;
  const payload = await apiGet<Raw>(`/categories/${encodeURIComponent(slug)}`, { tags: ['categories'] });
  const raw = unwrapData<Raw>(payload);
  return raw ? mapCategory(raw) : null;
});

export const getCollections = cache(async (): Promise<Collection[]> => {
  const payload = await apiGet('/collections', { tags: ['collections'] });
  return asList(payload)
    .map(mapCollection)
    .filter((c): c is Collection => c !== null);
});

export const getCollection = cache(async (slug: string): Promise<Collection | null> => {
  const payload = await apiGet<Raw>(`/collections/${encodeURIComponent(slug)}`, { tags: ['collections'] });
  const raw = unwrapData<Raw>(payload);
  return raw ? mapCollection(raw) : null;
});

/** Plain product lists (home page). Lists with filters use searchProducts(). */
export async function getProducts(filters: ProductFilters = {}): Promise<Paginated<ProductSummary>> {
  const limit = Math.min(filters.limit ?? 24, 60);
  const page = Math.max(filters.page ?? 1, 1);
  const payload = await apiGet<Raw>('/products', {
    tags: ['products'],
    query: { page, limit, sort: filters.sort ?? 'newest' },
  });
  const items = asList(payload)
    .map(mapProductSummary)
    .filter((p): p is ProductSummary => p !== null);
  const pagePayload = unwrapData<{ meta?: Raw }>(payload);
  const meta = (pagePayload?.meta ?? {}) as Raw;
  return {
    items,
    total: num(meta.total) ?? items.length,
    page: num(meta.page) ?? page,
    totalPages: num(meta.totalPages) ?? 1,
  };
}

/** The address of every product that customers can see, for the sitemap. Throws when the backend does not answer. */
export async function getAllProductSlugs(): Promise<string[]> {
  const slugs = await allPages(async (page) => {
    const { status, data } = await apiGetWithStatus<Raw>('/products', { tags: ['products'], revalidate: 3600, query: { page, limit: 100, sort: 'newest' } });
    if (!data) throw new Error(`Page ${page} of the products could not be loaded (status ${status})`);
    return {
      items: asList(data).map((p) => str(p.slug)).filter((slug): slug is string => Boolean(slug)),
      totalPages: num(unwrapData<{ meta?: Raw }>(data)?.meta?.totalPages) ?? 1,
    };
  });
  return [...new Set(slugs)];
}

export const getProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  const payload = await apiGet<Raw>(`/products/${encodeURIComponent(slug)}`, { tags: ['products', `product:${slug}`] });
  const raw = unwrapData<Raw>(payload);
  return raw ? mapProductDetail(raw) : null;
});

/** "Similar Products", "Frequently Bought Together" and "You May Also Like" for a product page. */
export async function getProductSections(slug: string): Promise<ProductSections> {
  const payload = await apiGet<Raw>(`/products/${encodeURIComponent(slug)}/recommendation-sections`, { tags: ['products'] });
  const raw = unwrapData<Raw>(payload) ?? {};
  const list = (value: unknown) =>
    asList(value)
      .map(mapProductSummary)
      .filter((p): p is ProductSummary => p !== null && p.slug !== slug)
      .slice(0, 12);
  return { similar: list(raw.similar), boughtTogether: list(raw.bought_together), alsoLike: list(raw.also_like) };
}

/* ---------- search and filters ---------- */

const PAGE_SIZE = 24;
function mapRange(raw: unknown): { min: number; max: number } | null {
  const range = raw as { min?: unknown; max?: unknown } | null | undefined;
  const [min, max] = [num(range?.min), num(range?.max)];
  return min !== undefined && max !== undefined ? { min, max } : null;
}

const EMPTY_RESULT: SearchResult = { items: [], total: 0, page: 1, limit: PAGE_SIZE, totalPages: 1, facets: [], price: null, weight: null };

/** CMS category ids behind website slugs (a merged category has several); null when a slug is unknown. */
async function categoryIds(slugs: string[]): Promise<string[] | null> {
  const categories = await getCategories();
  const ids = slugs.map((slug) => {
    const wanted = findMergedCategory(slug)?.slug ?? slug;
    const category = categories.find((c) => c.slug.toLowerCase() === wanted);
    return category ? (category.sourceIds ?? [category.id]) : null;
  });
  return ids.includes(null) ? null : ids.flatMap((i) => i ?? []);
}

/**
 * Product search with filters and counts (backend: GET /api/search/products).
 * `scope` fixes the category or collection of a category/collection page.
 */
export async function searchProducts(query: ListingQuery, scope: { categoryIds?: string[]; collectionId?: string } = {}): Promise<SearchResult> {
  const category = scope.categoryIds ?? (query.category.length ? await categoryIds(query.category) : undefined);
  if (category === null) return EMPTY_RESULT;

  const { status, data } = await apiGetWithStatus<Raw>('/search/products', {
    tags: ['products', 'categories'],
    query: {
      q: query.q,
      category: category?.join(','),
      collection: scope.collectionId,
      metal: query.metal.join(','),
      purity: query.purity.join(','),
      brand: query.brand,
      availability: query.availability.join(','),
      branch: query.branch.join(','),
      attributes: query.attributes,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      minWeight: query.minWeight,
      maxWeight: query.maxWeight,
      sort: query.sort,
      page: query.page,
      pageSize: PAGE_SIZE,
    },
  });
  const raw = unwrapData<Raw>(data);
  if (!raw) return { ...EMPTY_RESULT, unavailable: status !== 400 };

  const branches = branchFacet(Array.isArray(raw.branches) ? (raw.branches as FacetValue[]) : undefined);
  return {
    items: asList(raw.items)
      .map(mapSearchItem)
      .filter((p): p is ProductSummary => p !== null),
    total: num(raw.total) ?? 0,
    page: num(raw.page) ?? query.page,
    limit: PAGE_SIZE,
    totalPages: num(raw.totalPages) ?? 1,
    facets: [...mergeCategoryFacet(Array.isArray(raw.facets) ? (raw.facets as Facet[]) : []), ...(branches ? [branches] : [])],
    price: site.showPriceFilter ? mapRange(raw.price) : null,
    weight: mapRange(raw.weight),
  };
}

/** The product with this item code, if customers can see it. `answered` is false when the backend is down. */
export async function findProductByCode(code: string): Promise<{ slug?: string; answered: boolean }> {
  const { data } = await apiGetWithStatus<Raw>('/search/products', { tags: ['products'], query: { q: code, pageSize: PAGE_SIZE } });
  const raw = unwrapData<Raw>(data);
  const found = asList(raw?.items).find((item) => sameCode(str(item.sku) ?? '', code));
  return { slug: str(found?.slug), answered: raw !== null };
}

/** Search items are already reduced to card fields; only their names differ from the product API. */
function mapSearchItem(raw: Raw): ProductSummary | null {
  const images = Array.isArray(raw.images) ? (raw.images as Raw[]) : [];
  return mapProductSummary({
    ...raw,
    images: images.map((i) => ({ image_url: i.url, alt_text: i.alt })),
    facts: { primary_metal: raw.metal, purity: raw.purity, materials: raw.materials, gross_weight: raw.gross_weight, net_weight: raw.net_weight, sold_out: raw.sold_out },
  });
}

export async function getSuggestions(q: string): Promise<{ products: ProductSummary[]; categories: { name: string; slug: string; count: number }[] }> {
  const raw = unwrapData<Raw>(await apiGet<Raw>('/search/suggest', { tags: ['products', 'categories'], query: { q } })) ?? {};
  const facet = asList(raw.categories).map((c) => ({ value: String(c.slug), label: String(c.name), count: num(c.count) ?? 0 }));
  const [merged] = mergeCategoryFacet([{ key: 'category', label: '', values: facet }]);
  return {
    products: asList(raw.products)
      .map(mapSearchItem)
      .filter((p): p is ProductSummary => p !== null),
    categories: merged.values.map((v) => ({ name: v.label, slug: v.value, count: v.count })),
  };
}
