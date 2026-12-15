import 'server-only';
import { cache } from 'react';
import type { Category, Collection, Paginated, ProductDetail, ProductFilters, ProductSummary } from '@/types';
import { absoluteMediaUrl, apiGet, asList, unwrapData } from './client';
import { canonicalCategory, findMergedCategory, mergeCategories } from '@/lib/catalog/merged-categories';
import { num, str, titleCase } from '@/lib/utils/format';

type Raw = Record<string, unknown>;

const NEW_ARRIVAL_DAYS = 45;

/* ---------- mappers (whitelist only safe fields) ---------- */

function mapCategory(raw: Raw): Category | null {
  const slug = str(raw.slug);
  const name = str(raw.name);
  if (!slug || !name || (raw.status && raw.status !== 'ACTIVE')) return null;
  const count = (raw._count as Raw | undefined)?.products;
  return {
    id: String(raw.id),
    parentId: str(raw.parent_id),
    name,
    slug,
    description: str(raw.description),
    image: absoluteMediaUrl(str(raw.image_url)),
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
    image: absoluteMediaUrl(str(raw.image_url)),
  };
}

function metalOf(raw: Raw): { metal?: string; purity?: string; hasDiamond: boolean } {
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
    grossWeight: num(raw.gross_weight),
    netWeight: num(raw.net_weight),
    isFeatured: raw.is_featured === true,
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
  const diamondCt = pieces.map((p) => num(p.diamond_weight_ct) ?? 0).find((v) => v > 0);
  const stone = pieces.map((p) => num(p.actual_stone_weight_gm) ?? num(p.stone_weight_gm) ?? 0).find((v) => v > 0);
  return {
    ...summary,
    description: str(raw.description),
    shortDescription: str(raw.short_description),
    hasDiamond,
    diamondWeightCt: diamondCt,
    stoneWeight: stone,
    isHallmarked: pieces.some((p) => Boolean(str(p.huid))),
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

const MAX_BACKEND_LIMIT = 10_000;

const productOrder: Record<NonNullable<ProductFilters['sort']>, (a: Raw, b: Raw) => number> = {
  newest: (a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')),
  featured: (a, b) => Number(b.is_featured === true) - Number(a.is_featured === true) || productOrder.newest(a, b),
  name_asc: (a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')),
};

/**
 * One listing over several categories. The backend filters by a single category, so this reads the
 * first `page * limit` products of each one, sorts them together and cuts out the requested page.
 */
async function getProductsOfCategories(
  ids: string[],
  filters: ProductFilters,
  page: number,
  limit: number,
): Promise<Paginated<ProductSummary>> {
  const sort = filters.sort ?? 'newest';
  const payloads = await Promise.all(
    ids.map((id) =>
      apiGet<Raw>('/products', {
        tags: ['products'],
        query: {
          page: 1,
          limit: Math.min(page * limit, MAX_BACKEND_LIMIT),
          search: filters.search,
          metal: filters.metal?.toUpperCase(),
          purity: filters.purity,
          category_id: id,
          collection_id: filters.collectionId,
          sort,
        },
      }),
    ),
  );
  const total = payloads.reduce(
    (sum, payload) => sum + (num(unwrapData<{ meta?: Raw }>(payload)?.meta?.total) ?? asList(payload).length),
    0,
  );
  const items = payloads
    .flatMap(asList)
    .sort(productOrder[sort])
    .slice((page - 1) * limit, page * limit)
    .map(mapProductSummary)
    .filter((p): p is ProductSummary => p !== null);
  return { items, total, page, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function getProducts(filters: ProductFilters = {}): Promise<Paginated<ProductSummary>> {
  const limit = Math.min(filters.limit ?? 24, 60);
  const page = Math.max(filters.page ?? 1, 1);
  if (filters.categoryIds && filters.categoryIds.length > 1) {
    return getProductsOfCategories(filters.categoryIds, filters, page, limit);
  }
  const payload = await apiGet<Raw>('/products', {
    tags: ['products'],
    query: {
      page,
      limit,
      search: filters.search,
      metal: filters.metal?.toUpperCase(),
      purity: filters.purity,
      category_id: filters.categoryIds?.[0] ?? filters.categoryId,
      collection_id: filters.collectionId,
      sort: filters.sort ?? 'newest',
    },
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

export const getProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  const payload = await apiGet<Raw>(`/products/${encodeURIComponent(slug)}`, { tags: ['products', `product:${slug}`] });
  const raw = unwrapData<Raw>(payload);
  return raw ? mapProductDetail(raw) : null;
});

export async function getRelatedProducts(slug: string): Promise<ProductSummary[]> {
  const payload = await apiGet(`/products/${encodeURIComponent(slug)}/recommendations`, { tags: ['products'] });
  return asList(payload)
    .map((r) => mapProductSummary((r.product as Raw | undefined) ?? (r.recommended_product as Raw | undefined) ?? r))
    .filter((p): p is ProductSummary => p !== null && p.slug !== slug)
    .slice(0, 12);
}
