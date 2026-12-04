import { api, BACKEND_URL } from './api';
import { Product, PriceBreakup, LiveMetalRate } from '../types';
import { MOCK_PRODUCTS, MOCK_LIVE_RATES, CATEGORIES } from '../data/mockData';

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

function filterMockProducts(params?: {
  category?: string;
  search?: string;
  page?: number;
  sort?: string;
}): Product[] {
  if (params?.page && params.page > 1) {
    return [];
  }

  let list = [...MOCK_PRODUCTS];

  if (params?.category && params.category !== 'all') {
    const catLower = params.category.toLowerCase();
    const catNorm = normalizeCategoryTerm(params.category);
    list = list.filter((p) => {
      const pCatLower = p.category.toLowerCase();
      const pCatNorm = normalizeCategoryTerm(p.category);
      const pSlugLower = (p.categorySlug || p.category).toLowerCase();
      return (
        p.categoryId?.toLowerCase() === catLower ||
        pSlugLower === catLower ||
        pCatLower.includes(catLower) ||
        catLower.includes(pCatLower) ||
        pCatNorm.includes(catNorm) ||
        catNorm.includes(pCatNorm)
      );
    });
  }

  if (params?.search) {
    const q = params.search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.collection && p.collection.toLowerCase().includes(q)),
      );
    }
  }

  if (params?.sort === 'featured') {
    const featured = list.filter((p) => p.isFeatured);
    return featured.length > 0 ? featured : list;
  }

  return list;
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
  let dynamicPurity: Product['purity'] = metalComponent?.purity ?? '22K';

  if (nameLower.includes('diamond') || cntrLower.includes('diamond') || itemLower.startsWith('d.') || diWt > 0 || descLower.includes('diamond')) {
    dynamicMaterial = 'DIAMOND';
    dynamicPurity = nameLower.includes('14k') ? '14K' : (nameLower.includes('22k') || nameLower.includes('22 karat') ? '22K' : '18K');
  } else if (nameLower.includes('silver') || cntrLower.includes('silver') || itemLower.startsWith('s.')) {
    dynamicMaterial = 'SILVER';
    dynamicPurity = '925 Silver';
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
    price:
      priceBreakup?.price && priceBreakup.price > 0
        ? priceBreakup.price
        : parseFloat(raw.metadata?.['To Day Tot. Sales Amt']) || 0,
    images: (raw.images && raw.images.length > 0)
      ? raw.images.map((img: any) => {
          if (img.image_url?.startsWith('/')) return `${BACKEND_URL}${img.image_url}`;
          return img.image_url;
        })
      : ['https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=600&q=80'],
    inStock: raw.status === 'ACTIVE',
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

      if (result.length === 0 && (!params?.page || params.page === 1) && params?.category && params.category !== 'all') {
        return filterMockProducts(params);
      }

      return result;
    } catch {
      return filterMockProducts(params);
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

      return (
        MOCK_PRODUCTS.find((p) => p.id === idOrSlug || p.slug === idOrSlug) ?? null
      );
    } catch {
      return (
        MOCK_PRODUCTS.find((p) => p.id === idOrSlug || p.slug === idOrSlug) ?? null
      );
    }
  },

  getRecommendations: async (idOrSlug: string): Promise<Product[]> => {
    try {
      const res = await api.get(`/products/${idOrSlug}/recommendations`);
      const rawList = res.data?.data ?? res.data ?? [];
      return rawList.map((raw: any) => mapBackendProduct(raw, null));
    } catch {
      return MOCK_PRODUCTS.filter((p) => p.id !== idOrSlug && p.slug !== idOrSlug).slice(0, 4);
    }
  },

  getLiveRates: async (): Promise<LiveMetalRate[]> => {
    try {
      const res = await api.get('/rates');
      const rawRates = res.data?.data ?? res.data;
      if (rawRates && Array.isArray(rawRates) && rawRates.length > 0) {
        const mappedRates = rawRates.map((r: any) => {
          let change = 0;
          if (r.history && r.history.length > 0) {
            const latestHistory = r.history[0];
            // If updated directly in DB, rate != new_rate.
            // If updated via API, rate == new_rate, so we compare with old_rate.
            change = r.rate - (r.rate === latestHistory.new_rate ? latestHistory.old_rate : latestHistory.new_rate);
          }

          return {
            id: r.id,
            metal: r.material === 'SILVER' || r.material === 'PLATINUM' || r.material === 'DIAMOND' ?
              (r.material.charAt(0).toUpperCase() + r.material.slice(1).toLowerCase()) :
              `${r.material.charAt(0).toUpperCase() + r.material.slice(1).toLowerCase()} ${r.purity}`,
            purity: r.purity,
            ratePerGram: r.rate,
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
          'Diamond': 6,
        };

        const validRates = mappedRates.filter(r => r.ratePerGram > 0);

        return validRates.sort((a, b) => {
          const rankA = sortOrder[a.metal] || 99;
          const rankB = sortOrder[b.metal] || 99;
          return rankA - rankB;
        });
      }
      return MOCK_LIVE_RATES;
    } catch {
      return MOCK_LIVE_RATES;
    }
  },

  getCategories: async (): Promise<{ id: string; name: string }[]> => {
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
        }));
        return [{ id: 'all', name: 'All' }, ...mapped];
      }
      return CATEGORIES;
    } catch {
      return CATEGORIES;
    }
  },
};

