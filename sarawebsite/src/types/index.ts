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
  category?: { name: string; slug: string };
  collection?: { name: string; slug: string };
};

export type ProductDetail = ProductSummary & {
  description?: string;
  shortDescription?: string;
  hasDiamond: boolean;
  diamondWeightCt?: number;
  stoneWeight?: number;
  isHallmarked: boolean;
  branches: { name: string; city?: string }[];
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
  search?: string;
  metal?: string;
  purity?: string;
  categoryId?: string;
  /** Several categories listed together; takes the place of categoryId. */
  categoryIds?: string[];
  collectionId?: string;
  sort?: 'newest' | 'featured' | 'name_asc';
};
