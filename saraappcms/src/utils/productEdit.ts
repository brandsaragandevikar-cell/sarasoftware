/** Edit Product: a saved product as one row of the item table, and what is sent back when it is saved. */
import { MAX_FEATURED, blankRow, keywordProblems, keywordsOf, rowName, type BulkRow, type PreviewBody } from './bulkProducts.ts';
import { TAG_COLUMNS, isFixed, itemComponents, itemFromSaved, itemProblems, netWeight, tagDetailsOf, tagProblems, type SavedComponent, type TagDetails } from './itemRow.ts';
import { linksMainFirst } from './photoList.ts';

/** A product as GET /admin/products/:id gives it */
export interface ApiProduct {
  id: string;
  sku: string;
  name: string;
  short_description?: string | null;
  category_id?: string | null;
  collection_id?: string | null;
  status?: string | null;
  is_featured?: boolean | null;
  on_website_app?: boolean | null;
  sold_out_display?: string | null;
  product_type?: string | null;
  brand?: string | null;
  keywords?: string[] | null;
  attributes?: Record<string, unknown> | null;
  branches?: Array<{ branch_id: string }> | null;
  gross_weight?: number | null;
  net_weight?: number | null;
  metadata?: unknown;
  components?: SavedComponent[] | null;
  system_photos?: string[] | null;
  images?: Array<{ image_url: string; is_primary?: boolean | null; sort_order?: number | null }> | null;
  recommendations?: Array<{ recommended_product_id?: string; recommended_product?: { id: string } | null }> | null;
  /** Metal and purity as the website sees them, also for a product without price details */
  facts?: { materials?: string[] | null; purity?: string | null; gross_weight?: number | null; net_weight?: number | null } | null;
}

/** Fields a price line is sent with to the pricing engine */
const PRICE_FIELDS = [
  'component_type', 'material', 'purity', 'weight', 'weight_unit', 'rate_source',
  'fixed_charge', 'percentage_charge', 'per_gram_charge', 'labour_amount', 'labour_type',
] as const;

export function rowFromProduct(p: ApiProduct): { row: BulkRow; unfit: string | null; priced: boolean } {
  const known = {
    material: p.facts?.materials?.find((m) => m !== 'DIAMOND') ?? null,
    purity: p.facts?.purity ?? null,
    gross: p.facts?.gross_weight ?? null,
    net: p.facts?.net_weight ?? null,
  };
  const { item, unfit } = itemFromSaved(p, known);
  const images = [...(p.images ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const hasMain = images.some((img) => img.is_primary);
  const row: BulkRow = {
    ...blankRow(),
    ...item,
    ...tagDetailsOf(p.metadata),
    sku: p.sku ?? '',
    name: p.name ?? '',
    short_description: p.short_description ?? '',
    keywords: (p.keywords ?? []).join(', '),
    recommended_product_ids: (p.recommendations ?? []).map((r) => r.recommended_product_id || r.recommended_product?.id || '').filter(Boolean),
    is_featured: Boolean(p.is_featured),
    system_images: (p.system_photos ?? []).map((image_url, i) => ({ image_url, is_primary: i === 0 })),
    images: images.map((img, i) => ({ image_url: img.image_url, is_primary: hasMain ? Boolean(img.is_primary) : i === 0 })),
    category_id: p.category_id ?? null,
    collection_id: p.collection_id ?? null,
    product_type: p.product_type || 'JEWELLERY',
    brand: p.brand ?? '',
    sold_out_display: p.sold_out_display ?? '',
    status: p.status || 'ACTIVE',
    on_website_app: Boolean(p.on_website_app),
    branch_ids: (p.branches ?? []).map((b) => b.branch_id),
  };
  return { row, unfit, priced: (p.components ?? []).length > 0 };
}

/**
 * What PUT /admin/products/:id gets. Price details and weights only with `writePrice`, and only the tag details that
 * were changed here, so values imported from the ERP stay exactly as they are.
 */
export function editPayload(row: BulkRow, original: BulkRow, opts: { writePrice: boolean; attributes: Record<string, string> }): Record<string, unknown> {
  const tags = (Object.keys(TAG_COLUMNS) as Array<keyof TagDetails>).filter((key) => row[key].trim() !== original[key].trim());
  const attributes = Object.fromEntries(Object.entries(opts.attributes).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));
  return {
    sku: row.sku.trim(),
    name: rowName(row),
    category_id: row.category_id || null,
    collection_id: row.collection_id || null,
    status: row.status || 'ACTIVE',
    on_website_app: Boolean(row.on_website_app),
    sold_out_display: row.sold_out_display || null,
    is_featured: row.is_featured,
    product_type: row.product_type || 'JEWELLERY',
    brand: row.brand.trim() || null,
    keywords: keywordsOf(row),
    short_description: row.short_description.trim() || null,
    recommended_product_ids: row.recommended_product_ids,
    branch_ids: row.branch_ids ?? [],
    system_photos: linksMainFirst(row.system_images),
    images: row.images.map((img, i) => ({ image_url: img.image_url, is_primary: img.is_primary, sort_order: i })),
    attributes,
    ...(tags.length > 0 ? { tag_details: Object.fromEntries(tags.map((key) => [key, row[key].trim()])) } : {}),
    ...(opts.writePrice ? { gross_weight: Number(row.gross) || 0, net_weight: Math.max(netWeight(row), 0), components: itemComponents(row) } : {}),
  };
}

/** What stops saving. The price part is checked only when it will be written. */
export function editProblems(row: BulkRow, opts: { checkPrice: boolean; featuredElsewhere: number }): string[] {
  const problems: string[] = [];
  if (!row.sku.trim()) problems.push('Tag No is missing');
  if (!rowName(row)) problems.push('Name on website is missing');
  if (opts.checkPrice) problems.push(...itemProblems(row));
  problems.push(...tagProblems(row), ...keywordProblems(row));
  if (row.is_featured && opts.featuredElsewhere + 1 > MAX_FEATURED) problems.push(`The homepage can feature only ${MAX_FEATURED} products`);
  return problems;
}

/** What to price: the saved price details while the row is unchanged (the real price), else the row as it is now. */
export function editPreviewBody(p: ApiProduct, row: BulkRow, writePrice: boolean): PreviewBody | null {
  const place = { product_id: p.id, sku: row.sku.trim() || p.sku, category_id: row.category_id || undefined, branch_id: row.branch_ids?.[0] || undefined };
  if (writePrice) {
    // A Fixed row is priced by its typed price, so it needs no weight
    if (!row.purity.trim() || (!isFixed(row) && netWeight(row) <= 0)) return null;
    return { ...place, net_weight: Math.max(netWeight(row), 0), components: itemComponents(row).map((c) => ({ ...c, metadata: undefined })) };
  }
  const saved = p.components ?? [];
  if (saved.length === 0) return null;
  const components = saved.map((c) => {
    const line: Record<string, unknown> = {};
    for (const field of PRICE_FIELDS) if (c[field] !== null && c[field] !== undefined) line[field] = c[field];
    if (line.component_type === 'MAKING_CHARGE') line.component_type = 'MAKING';
    return line;
  });
  return { ...place, net_weight: p.net_weight && p.net_weight > 0 ? p.net_weight : undefined, components };
}
