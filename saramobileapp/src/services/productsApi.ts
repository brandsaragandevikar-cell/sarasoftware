import { api, BACKEND_URL } from './api';
import { Product, PriceBreakup, LiveMetalRate } from '../types';
import { CATEGORIES } from '../data/mockData';

function normalizeCategoryTerm(term: string): string {
  return term
    .toLowerCase()
    .trim()
    .replace(/manglasutra/g, 'mangalsutra')
    .replace(/necklase/g, 'necklace')
    .replace(/eartings|earings/g, 'earrings')
    .replace(/s$/, '');
}

function getCategorySearchFallback(categoryParam: string): string {
  const norm = normalizeCategoryTerm(categoryParam);
  if (norm.includes('mangalsutra')) return 'Mangalsutra';
  if (norm.includes('mekhla')) return 'Mekhla';
  if (norm.includes('necklace')) return 'Necklace';
  if (norm.includes('bangle')) return 'Bangle';
  if (norm.includes('earring')) return 'Earring';
  if (norm.includes('ring')) return 'Ring';
  return categoryParam.replace(/s$/i, '');
}


// Maps the raw backend product + price_breakup API responses into the Product type used by the UI.
function mapBackendProduct(raw: any, priceBreakup: any): Product {
  const metalComponent = raw.components?.find((c: any) => c.component_type === 'METAL');
  const diamondComponent = raw.components?.find((c: any) => c.component_type === 'DIAMOND');

  const mappedBreakup: PriceBreakup = priceBreakup
    ? {
      goldRatePerGram: priceBreakup.price_breakup?.gold
        ? Math.round(priceBreakup.price_breakup.gold / (metalComponent?.weight || 1))
        : 0,
      netGoldWeight: metalComponent?.weight ?? 0,
      goldValue: priceBreakup.price_breakup?.gold ?? 0,
      diamondValue: priceBreakup.price_breakup?.diamond ?? 0,
      stoneValue: priceBreakup.price_breakup?.stone ?? 0,
      makingCharges: priceBreakup.price_breakup?.making ?? 0,
      grossTotal: priceBreakup.price_breakup?.subtotal ?? 0,
      gstRate: priceBreakup.gst_rate ?? priceBreakup.price_breakup?.gst_rate ?? 3,
      gstAmount: priceBreakup.price_breakup?.gst ?? 0,
      finalPrice: priceBreakup.price_breakup?.total ?? 0,
    }
    : {
      goldRatePerGram: 0,
      netGoldWeight: 0,
      goldValue: 0,
      diamondValue: 0,
      stoneValue: 0,
      makingCharges: 0,
      grossTotal: 0,
      gstRate: 0,
      gstAmount: 0,
      finalPrice: 0,
    };

  const nameLower = raw.name?.toLowerCase() || '';
  const itemLower = (raw.metadata?.Item || '').toLowerCase();
  const cntrLower = (raw.metadata?.['Cntr Name'] || '').toLowerCase();
  const descLower = (raw.description || raw.short_description || '').toLowerCase();
  const skuLower = (raw.sku || '').toLowerCase();
  const diWt = parseFloat(raw.metadata?.['Di. Wt']) || diamondComponent?.weight || 0;

  let dynamicMaterial: Product['material'] = metalComponent?.material ?? 'GOLD';
  // FIXED says how a product is priced (a set price), not its purity: use the purity the server worked out
  const ownPurity = metalComponent?.purity === 'FIXED' ? raw.facts?.purity : metalComponent?.purity;
  let dynamicPurity: Product['purity'] = ownPurity ?? '22K';

  if (nameLower.includes('diamond') || cntrLower.includes('diamond') || itemLower.startsWith('d.') || diWt > 0 || descLower.includes('diamond')) {
    dynamicMaterial = 'DIAMOND';
    dynamicPurity = nameLower.includes('14k') ? '14K' : (nameLower.includes('22k') || nameLower.includes('22 karat') ? '22K' : '18K');
  } else if (nameLower.includes('silver') || cntrLower.includes('silver') || itemLower.startsWith('s.')) {
    dynamicMaterial = 'SILVER';
    dynamicPurity = metalComponent?.purity === '999' ? '999 Silver' : '925 Silver';
  } else if (nameLower.includes('platinum') || itemLower.includes('platinum')) {
    dynamicMaterial = 'PLATINUM';
    dynamicPurity = '950 Platinum';
  } else if (nameLower.includes('18k') || nameLower.includes('18 karat') || nameLower.includes('18kt') || cntrLower.includes('18ct') || itemLower.includes('18ct') || descLower.includes('18k')) {
    dynamicMaterial = 'GOLD';
    dynamicPurity = '18K';
  } else if (nameLower.includes('22k') || nameLower.includes('22 karat') || nameLower.includes('22kt') || descLower.includes('22 karat') || descLower.includes('22k')) {
    dynamicMaterial = 'GOLD';
    dynamicPurity = '22K';
  } else if (nameLower.includes('14k') || descLower.includes('14k')) {
    dynamicMaterial = 'GOLD';
    dynamicPurity = '14K';
  } else if (nameLower.includes('24k') || descLower.includes('24k')) {
    dynamicMaterial = 'GOLD';
    dynamicPurity = '24K';
  } else {
    dynamicMaterial = 'GOLD';
    dynamicPurity = '22K';
  }

  const grossWt = raw.gross_weight ?? metalComponent?.weight ?? (parseFloat(raw.metadata?.['Gross Wt']) || 0);
  const netWt = raw.net_weight ?? metalComponent?.weight ?? (parseFloat(raw.metadata?.['Net Wt']) || 0);

  return {
    id: raw.id,
    sku: raw.sku,
    slug: raw.slug,
    name: raw.name,
    description: raw.description ?? raw.short_description ?? '',
    category: raw.category?.name ?? 'Jewellery',
    categorySlug: raw.category?.slug ?? 'jewellery',
    categoryId: raw.category_id ?? raw.category?.id,
    collection: raw.collection?.name,
    material: dynamicMaterial,
    purity: dynamicPurity,
    grossWeight: grossWt,
    netWeight: netWt,
    diamondWeightCarat: diWt > 0 ? diWt : undefined,
    // 0 = price on request. The imported sheet's sales amount is never shown: it does not follow the gold rate
    price: priceBreakup?.price && priceBreakup.price > 0 ? priceBreakup.price : 0,
    images: (raw.images && raw.images.length > 0)
      ? raw.images.map((img: any) => {
          if (img.image_url?.startsWith('/')) return `${BACKEND_URL}${img.image_url}`;
          return img.image_url;
        })
      : ['https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=600&q=80'],
    inStock: raw.status === 'ACTIVE',
    soldOut: raw.facts?.sold_out === true,
    isFeatured: raw.is_featured ?? false,
    priceBreakup: mappedBreakup,
    branchAvailability:
      raw.branches?.map((b: any) => ({
        branchId: b.branch_id,
        branchName: b.branch?.name ?? '',
        city: b.branch?.city ?? '',
        inStock: b.availability_status === 'ACTIVE',
        quantity: b.stock_quantity ?? 0,
        address: b.branch?.address,
        contactNumber: b.branch?.phone,
      })) ?? [],
  };
}

/** Converts a Live Rate to per gram (per carat for diamonds) using its stored unit. */
export function ratePerGram(material: string, rate: number, unit?: string | null): number {
  const u = String(unit || '').trim().toUpperCase();
  const value = Number(rate) || 0;
  if (String(material).toUpperCase() === 'DIAMOND' || u === 'CT' || u === 'CARAT') return value;
  // A "per GM" value over Rs 25,000 is a CMS price: Silver per kg, Gold & Platinum per 10 gm
  const tooBigForGram = (!u || u === 'GM' || u === 'G' || u === 'GRAM') && value > 25000;
  if (tooBigForGram && String(material).toUpperCase() === 'SILVER') return Math.round((value / 1000) * 100) / 100;
  if (u.includes('10G') || tooBigForGram) return Math.round((value / 10) * 100) / 100;
  if (u === 'KG' || u === '1KG') return Math.round((value / 1000) * 100) / 100;
  return value;
}

/** Customer-facing rate: Gold & Platinum per 10 gm, Silver per kg, Diamond per carat. */
export function rateForDisplay(material: string, perGram: number): { displayRate: number; displayUnit: '10g' | 'kg' | 'ct' } {
  const m = String(material).toUpperCase();
  if (m === 'DIAMOND') return { displayRate: Math.round(perGram * 100) / 100, displayUnit: 'ct' };
  if (m === 'SILVER') return { displayRate: Math.round(perGram * 1000), displayUnit: 'kg' };
  return { displayRate: Math.round(perGram * 10), displayUnit: '10g' };
}

/** Short unit label for a displayed rate, e.g. "/10 gm". */
export function rateUnitLabel(unit: '10g' | 'kg' | 'ct'): string {
  return unit === 'kg' ? '/kg' : unit === 'ct' ? '/ct' : '/10 gm';
}

export const productsApi = {
  getProducts: async (params?: { category?: string; search?: string; page?: number; sort?: string }): Promise<Product[]> => {
    try {
      const apiParams: any = { limit: 50, page: params?.page || 1 };
      if (params?.search) apiParams.search = params.search;
      if (params?.sort) apiParams.sort = params.sort;
      if (params?.category && params.category !== 'all') {
        apiParams.category_id = params.category;
      }

      const res = await api.get('/products', { params: apiParams });
      // The backend ResponseInterceptor wraps the response in { success, data }
      // For products, data is { data: [...], meta: ... } because of pagination
      const responseData = res.data?.data ?? res.data;
      let rawList = Array.isArray(responseData) ? responseData : responseData?.data || [];

      // Fallback: if filtering by a category name/slug/id returned 0 items (e.g. 'Mangalsutras' vs 'Manglasutra' or 'Mangalsutra' product names),
      // query by search term on the backend so matching products (like SKU GMS-* / name 'Mangalsutra') are returned.
      if (rawList.length === 0 && params?.category && params.category !== 'all' && !params?.search) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.category);
        if (!isUuid) {
          const searchFallback = getCategorySearchFallback(params.category);
          const fallbackRes = await api.get('/products', {
            params: {
              limit: 50,
              page: params?.page || 1,
              search: searchFallback,
            },
          });
          const fallbackData = fallbackRes.data?.data ?? fallbackRes.data;
          rawList = Array.isArray(fallbackData) ? fallbackData : fallbackData?.data || [];
        }
      }

      const result = rawList.map((raw: any) =>
        mapBackendProduct(raw, raw?.price_breakup ? raw : null),
      );

      // Only real products from the server: an empty result stays empty, and errors reach the screen
      // (which shows the SARA loader with a retry) instead of sample products.
      return result;
    } catch (err) {
      console.warn('[Products] Could not load products', err);
      throw err;
    }
  },

  getProductById: async (idOrSlug: string): Promise<Product | null> => {
    try {
      // Fetch the product details and live price breakup in parallel
      const [productRes, priceRes] = await Promise.all([
        api.get(`/products/${idOrSlug}`),
        api.get(`/products/${idOrSlug}/price-breakup`).catch(() => ({ data: null })),
      ]);

      const productData = productRes.data?.data ?? productRes.data;
      const priceData = priceRes.data?.data ?? priceRes.data;

      if (productData) {
        return mapBackendProduct(productData, priceData);
      }

      return null;
    } catch (err: any) {
      // A missing product is "not found"; any other failure goes to the screen's retry state
      if (err?.response?.status === 404) return null;
      throw err;
    }
  },

  getRecommendations: async (idOrSlug: string): Promise<Product[]> => {
    try {
      const res = await api.get(`/products/${idOrSlug}/recommendations`);
      const rawList = res.data?.data ?? res.data ?? [];
      return rawList.map((raw: any) => mapBackendProduct(raw, null));
    } catch {
      return [];
    }
  },

  /** Live Rates are stored per 10 gm (Gold, Platinum), per kg (Silver) or per carat (Diamond); the app shows Gold & Platinum per 10 gm, Silver per kg, Diamond per carat. */
  getLiveRates: async (): Promise<LiveMetalRate[]> => {
    try {
      const res = await api.get('/rates');
      const rawRates = res.data?.data ?? res.data;
      if (rawRates && Array.isArray(rawRates) && rawRates.length > 0) {
        const mappedRates = rawRates.map((r: any) => {
          const perGram = ratePerGram(r.material, r.rate, r.unit);
          const display = rateForDisplay(r.material, perGram);
          let change = 0;
          if (r.history && r.history.length > 0) {
            const latestHistory = r.history[0];
            // If updated directly in DB, rate != new_rate.
            // If updated via API, rate == new_rate, so we compare with old_rate.
            const previous = r.rate === latestHistory.new_rate ? latestHistory.old_rate : latestHistory.new_rate;
            // Stored rates use the CMS unit (per 10 gm / per kg); show the change in the same unit as the displayed rate
            const previousDisplay = rateForDisplay(r.material, ratePerGram(r.material, previous, r.unit)).displayRate;
            // A purity priced again after 0 (not in use) has no earlier price to compare with
            change = previousDisplay > 0 ? Math.round((display.displayRate - previousDisplay) * 100) / 100 : 0;
          }

          return {
            id: r.id,
            metal: r.material === 'SILVER' || r.material === 'PLATINUM' ?
              (r.material.charAt(0).toUpperCase() + r.material.slice(1).toLowerCase()) :
              `${r.material.charAt(0).toUpperCase() + r.material.slice(1).toLowerCase()} ${r.purity}`,
            purity: r.purity,
            ratePerGram: perGram,
            ...display,
            change: change,
            updatedAt: r.effective_from,
          };
        });

        const sortOrder: Record<string, number> = {
          'Gold 24K': 1,
          'Gold 22K': 2,
          'Gold 18K': 3,
          'Silver': 4,
          'Platinum': 5,
        };

        const validRates = mappedRates.filter(r => r.ratePerGram > 0);

        return validRates.sort((a, b) => {
          const rankA = sortOrder[a.metal] || (a.metal.startsWith('Diamond') ? 100 : 99);
          const rankB = sortOrder[b.metal] || (b.metal.startsWith('Diamond') ? 100 : 99);
          return rankA - rankB;
        });
      }
      // No sample prices: if rates can't be loaded, the rates banner simply stays hidden
      return [];
    } catch {
      return [];
    }
  },

  getCategories: async (): Promise<{ id: string; name: string; description?: string }[]> => {
    try {
      const res = await api.get('/categories');
      const raw = res.data?.data ?? res.data;
      const list = Array.isArray(raw) ? raw : raw?.data ?? [];
      if (list.length > 0) {
        // Only include categories that have products (count > 0)
        const categoriesWithProducts = list.filter((c: any) => {
          const productCount = c._count?.products ?? c.productCount ?? 0;
          return productCount > 0;
        });
        const mapped = categoriesWithProducts.map((c: any) => ({
          id: c.id,
          slug: c.slug ?? c.id,
          name: c.name,
          description: c.description?.trim() || undefined,
        }));
        return [{ id: 'all', name: 'All' }, ...mapped];
      }
      return CATEGORIES;
    } catch {
      return CATEGORIES;
    }
  },
};

