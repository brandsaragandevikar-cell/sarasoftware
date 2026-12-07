import type { MetadataRoute } from 'next';
import { getCategories, getCollections, getProducts } from '@/lib/api/catalog';
import { getBranches } from '@/lib/api/stores';
import { absoluteUrl } from '@/lib/seo/jsonld';

export const revalidate = 3600;

const STATIC_PATHS = [
  ['/', 1, 'daily'],
  ['/collections', 0.8, 'weekly'],
  ['/search', 0.7, 'daily'],
  ['/stores', 0.8, 'monthly'],
  ['/offers', 0.7, 'weekly'],
  ['/gold-rate-today', 0.8, 'daily'],
  ['/book-appointment', 0.6, 'monthly'],
  ['/custom-jewellery', 0.6, 'monthly'],
  ['/about', 0.5, 'yearly'],
  ['/contact', 0.5, 'yearly'],
  ['/faq', 0.4, 'monthly'],
  ['/privacy-policy', 0.2, 'yearly'],
  ['/terms', 0.2, 'yearly'],
  ['/exchange-policy', 0.3, 'yearly'],
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [categories, collections, branches] = await Promise.all([getCategories(), getCollections(), getBranches()]);

  // Products: walk the public listing page by page (bounded).
  const productSlugs: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await getProducts({ page, limit: 60, sort: 'newest' });
    productSlugs.push(...res.items.map((p) => p.slug));
    if (page >= res.totalPages || res.items.length === 0) break;
  }

  const xmlUrl = (path: string) => absoluteUrl(path).replace(/&/g, '&amp;');

  return [
    ...STATIC_PATHS.map(([path, priority, changeFrequency]) => ({ url: xmlUrl(path), lastModified: now, priority, changeFrequency })),
    ...categories.map((c) => ({ url: xmlUrl(`/category/${c.slug}`), lastModified: now, priority: 0.8, changeFrequency: 'weekly' as const })),
    ...collections.map((c) => ({ url: xmlUrl(`/collections/${c.slug}`), lastModified: now, priority: 0.7, changeFrequency: 'weekly' as const })),
    ...branches.map((b) => ({ url: xmlUrl(`/stores/${b.slug}`), lastModified: now, priority: 0.7, changeFrequency: 'monthly' as const })),
    ...productSlugs.map((slug) => ({ url: xmlUrl(`/product/${slug}`), lastModified: now, priority: 0.6, changeFrequency: 'weekly' as const })),
  ];
}
