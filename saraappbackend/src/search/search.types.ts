import { AttributeDefinition, GOLD_PURITIES, SILVER_ORNAMENTS, inStoreBranchIds, productFacts, type ProductForFacts } from './product-facts.util';

export const METALS = ['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND'] as const;
export const PURITIES = [...GOLD_PURITIES, SILVER_ORNAMENTS] as const;
export const AVAILABILITIES = ['IN_STORE', 'ON_REQUEST'] as const;
export const SORTS = ['relevance', 'newest', 'price_asc', 'price_desc', 'featured', 'name_asc'] as const;
export type SearchSort = (typeof SORTS)[number];

/** A product as the search index holds it: customer-safe fields only (no cost, labour, supplier or staff data). */
export interface SearchDocument {
  id: string;
  slug: string;
  sku: string;
  name: string;
  description: string;
  keywords: string[];
  /** "22K Gold", "Silver Ornaments", "Diamond": lets customers type what they see on the cards. */
  terms: string[];
  category_id: string | null;
  /** The category and its parent, so a main category also lists its sub-categories' products. */
  category_ids: string[];
  category_slug: string | null;
  category_name: string | null;
  collection_id: string | null;
  collection_slug: string | null;
  collection_name: string | null;
  brand: string | null;
  /** Metal filter values. Empty for coins, which must never show up under Gold or Silver. */
  searchable_materials: string[];
  primary_metal: string | null;
  /** Purity filter value (gold karats and silver ornaments only). Null for coins. */
  purity: string | null;
  purity_label: string | null;
  product_type: string;
  is_coin: boolean;
  price: number | null;
  availability: string;
  /** Showrooms where the product is in stock; empty when it is on request. */
  branch_ids: string[];
  /** Tagged design with no piece at a showroom counter: shown as unavailable */
  sold_out: boolean;
  is_visible: true;
  is_featured: boolean;
  images: Array<{ url: string; alt: string | null }>;
  gross_weight: number | null;
  net_weight: number | null;
  attributes: Record<string, string>;
  created_at: number;
  updated_at: number;
}

export interface SearchFilters {
  q?: string;
  categoryIds?: string[];
  collectionIds?: string[];
  metals?: string[];
  purities?: string[];
  brands?: string[];
  availability?: string[];
  branchIds?: string[];
  minPrice?: number;
  maxPrice?: number;
  /** Net weight in grams */
  minWeight?: number;
  maxWeight?: number;
  attributes?: Record<string, string[]>;
}

export interface SearchOptions {
  sort: SearchSort;
  page: number;
  pageSize: number;
  attributeKeys: string[];
}

/** Facet group -> value -> number of products. Dynamic attributes use "attributes.<key>". */
export type FacetCounts = Record<string, Record<string, number>>;

export interface EngineResult {
  items: SearchDocument[];
  total: number;
  facets: FacetCounts;
  price: { min: number; max: number } | null;
  /** Lowest and highest net weight in grams; null when no product has one. */
  weight: { min: number; max: number } | null;
}

export interface SearchEngine {
  search(filters: SearchFilters, options: SearchOptions): Promise<EngineResult>;
}

export const FACET_GROUPS = ['category_id', 'searchable_materials', 'purity', 'brand', 'availability', 'branch_ids'] as const;

export interface ProductForIndex extends ProductForFacts {
  id: string;
  slug: string;
  sku: string;
  name: string;
  keywords?: string[];
  brand?: string | null;
  is_featured: boolean;
  category_id: string | null;
  collection_id: string | null;
  price?: number;
  created_at: Date;
  updated_at: Date;
  images: Array<{ image_url: string; alt_text: string | null; is_primary: boolean }>;
  category?: { id: string; slug: string; name: string; parent_id: string | null; attribute_schema?: unknown } | null;
  collection?: { id: string; slug: string; name: string } | null;
}

const title = (v: string) => v.charAt(0) + v.slice(1).toLowerCase();

export function toSearchDocument(p: ProductForIndex): SearchDocument {
  const facts = productFacts(p);
  const purityFacet = !facts.is_coin && (
    (facts.primary_metal === 'GOLD' && (GOLD_PURITIES as readonly string[]).includes(facts.purity ?? '')) ||
    (facts.primary_metal === 'SILVER' && facts.purity === SILVER_ORNAMENTS)
  ) ? facts.purity : null;
  const metalName = facts.primary_metal ? title(facts.primary_metal) : '';
  const images = [...p.images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  return {
    id: p.id,
    slug: p.slug,
    sku: p.sku,
    name: p.name.trim().replace(/\s+/g, ' '),
    description: [p.short_description, p.description].filter(Boolean).join(' '),
    keywords: p.keywords ?? [],
    terms: [
      ...(metalName ? [purityFacet && purityFacet !== SILVER_ORNAMENTS ? `${purityFacet} ${metalName}` : metalName] : []),
      ...(purityFacet === SILVER_ORNAMENTS ? ['Silver Ornaments'] : []),
      ...(facts.materials.includes('DIAMOND') ? ['Diamond'] : []),
      ...(facts.is_coin ? ['Coin'] : []),
    ],
    category_id: p.category_id,
    category_ids: [p.category_id, p.category?.parent_id].filter((id): id is string => Boolean(id)),
    category_slug: p.category?.slug ?? null,
    category_name: p.category?.name ?? null,
    collection_id: p.collection_id,
    collection_slug: p.collection?.slug ?? null,
    collection_name: p.collection?.name ?? null,
    brand: p.brand?.trim() || null,
    searchable_materials: facts.is_coin ? [] : facts.materials,
    primary_metal: facts.primary_metal,
    purity: purityFacet,
    purity_label: facts.purity,
    product_type: facts.product_type,
    is_coin: facts.is_coin,
    price: p.price && p.price > 0 ? p.price : null,
    availability: facts.availability,
    branch_ids: inStoreBranchIds(p),
    sold_out: facts.sold_out,
    is_visible: true,
    is_featured: p.is_featured,
    images: images.slice(0, 2).map((i) => ({ url: i.image_url, alt: i.alt_text })),
    gross_weight: facts.gross_weight,
    net_weight: facts.net_weight,
    attributes: Object.fromEntries(facts.attributes.map((a) => [a.key, a.value])),
    created_at: p.created_at.getTime(),
    updated_at: p.updated_at.getTime(),
  };
}

export type { AttributeDefinition };

/** Spellings customers use for the same thing. Product names are never changed. */
export const SYNONYM_GROUPS: string[][] = [
  ['bangle', 'bangles', 'bangdi', 'kangan'],
  ['earring', 'earrings', 'earing', 'earings', 'bali', 'jhumka', 'jhumki'],
  ['mangalsutra', 'mangalsutras', 'manglasutra', 'mangal sutra'],
  ['necklace', 'necklaces', 'neckless', 'haar', 'har'],
  ['payal', 'payals', 'anklet', 'anklets'],
  ['nath', 'nathni', 'nathnis', 'nose ring'],
  ['nose pin', 'nose pins', 'nosepin'],
  ['tikka', 'tikkas', 'tika', 'teeka', 'maang tikka', 'mang tikka'],
  ['kada', 'kadas', 'kadaa'],
  ['brooch', 'brooches', 'broach', 'broaches'],
  ['bajubandh', 'baju band', 'armlet'],
  ['murti', 'murtis', 'idol', 'idols'],
  ['pendant', 'pendants', 'pendent', 'locket'],
  ['bandi', 'bandhi'],
  ['lucky', 'bracelet', 'bracelets'],
];
