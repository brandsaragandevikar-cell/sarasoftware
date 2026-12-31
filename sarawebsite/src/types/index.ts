/**
 * Public, website-safe data shapes. The API layer maps backend responses into these
 * types and drops everything else (making charges, prices, component costs, staff,
 * barcodes, stock counts), so internal data never reaches the browser.
 */

export type ImageRef = { url: string; alt: string };

export type Category = {
  id: string;
  parentId?: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  /** Products a customer can see. 0 = leave the category out of menus. */
  productCount?: number;
  /** CMS category ids behind a category that merges several (see lib/catalog/merged-categories). */
  sourceIds?: string[];
};

export type Collection = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
};

export type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  images: ImageRef[];
  metal?: string; // e.g. "Gold"
  purity?: string; // e.g. "22K"
  grossWeight?: number; // grams
  netWeight?: number; // grams
  isFeatured: boolean;
  isNew: boolean;
  /** Tagged design with no piece left at the showroom counter: shown as unavailable */
  soldOut: boolean;
  category?: { name: string; slug: string };
  collection?: { name: string; slug: string };
};

/** A CMS-defined detail of a category, e.g. ring size. */
export type ProductAttribute = { label: string; value: string };

export type ProductDetail = ProductSummary & {
  description?: string;
  shortDescription?: string;
  hasDiamond: boolean;
  diamondWeightCt?: number;
  stoneWeight?: number;
  isHallmarked: boolean;
  brand?: string;
  attributes: ProductAttribute[];
  branches: { name: string; city?: string }[];
};

/** Product page sections; a section without real data is empty and not shown. */
export type ProductSections = { similar: ProductSummary[]; boughtTogether: ProductSummary[]; alsoLike: ProductSummary[] };

export type FacetValue = { value: string; label: string; count: number };
export type Facet = { key: string; label: string; values: FacetValue[] };
export type SearchResult = Paginated<ProductSummary> & {
  /** How many products fit on a page. */
  limit: number;
  facets: Facet[];
  /** Lowest and highest price in this list; null when no product has a published price. */
  price: { min: number; max: number } | null;
  /** Lowest and highest net weight in grams in this list, whatever weight is chosen; null when no product has one. */
  weight: { min: number; max: number } | null;
  /** True when the list could not be loaded at all. */
  unavailable?: boolean;
};

export type Paginated<T> = { items: T[]; total: number; page: number; totalPages: number };

export type Branch = {
  id: string;
  slug: string;
  code: string;
  name: string;
  address?: string;
  city?: string;
  phone?: string;
  isMain: boolean;
  // Website details from CMS > Branches (all optional)
  whatsapp?: string;
  email?: string;
  openingHours?: string;
  mapUrl?: string;
  latitude?: number;
  longitude?: number;
  image?: string;
  description?: string;
};

export type MetalRate = {
  metal: string; // "Gold" | "Silver" | "Platinum" | ...
  purity: string;
  ratePerGram: number;
  /** Rate as shown to customers: Gold & Platinum per 10 gm, Silver per kg. */
  displayRate: number;
  displayUnit: '10g' | 'kg';
  updatedAt?: string;
};

export type ProductFilters = {
  page?: number;
  limit?: number;
  sort?: 'newest' | 'featured' | 'name_asc';
};
