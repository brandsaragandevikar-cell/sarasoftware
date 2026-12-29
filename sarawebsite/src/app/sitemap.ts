import type { MetadataRoute } from 'next';
import { getCategories, getCollections, getProducts } from '@/lib/api/catalog';
import { getBranches } from '@/lib/api/stores';
import { getBlogCategories, getBlogPosts, getGallery, type BlogSummary } from '@/lib/api/website';
import { absoluteUrl } from '@/lib/seo/jsonld';
import { productHref } from '@/lib/utils/urls';

export const revalidate = 3600;

const STATIC_PATHS = [
  ['/', 1, 'daily'],
  ['/collections', 0.8, 'weekly'],
  ['/search', 0.7, 'daily'],
  ['/stores', 0.8, 'monthly'],
  ['/schemes/suvarna-samruddhi', 0.8, 'weekly'],
  ['/schemes/suvarna-vruddhi', 0.6, 'monthly'],
  ['/schemes/gold-rate-booking', 0.6, 'monthly'],
  ['/gold-rate-today', 0.8, 'daily'],
  ['/book-appointment', 0.6, 'monthly'],
  ['/custom-jewellery', 0.6, 'monthly'],
  ['/about', 0.5, 'yearly'],
  ['/contact', 0.5, 'yearly'],
  ['/faq', 0.4, 'monthly'],
  ['/privacy-policy', 0.2, 'yearly'],
  ['/terms', 0.2, 'yearly'],
  ['/exchange-policy', 0.3, 'yearly'],
  ['/cookies', 0.2, 'yearly'],
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, collections, branches, gallery, blogCategories] = await Promise.all([
    getCategories(),
    getCollections(),
    getBranches(),
    getGallery(),
    getBlogCategories(),
  ]);

  // Blog articles (bounded).
  const posts: BlogSummary[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await getBlogPosts(page);
    posts.push(...res.items);
    if (page >= res.totalPages || res.items.length === 0) break;
  }

  // Products: walk the public listing page by page (bounded).
  const productSlugs: string[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await getProducts({ page, limit: 60, sort: 'newest' });
    productSlugs.push(...res.items.map((p) => p.slug));
    if (page >= res.totalPages || res.items.length === 0) break;
  }

  const xmlUrl = (path: string) => absoluteUrl(path).replace(/&/g, '&amp;');

  // "Changed on" is given only where it is known: Google stops trusting a sitemap in which everything changed just now
  const changedOn = (p: BlogSummary) => {
    const date = [p.updatedAt, p.publishedAt].filter((d): d is string => Boolean(d)).sort().pop();
    return date ? { lastModified: new Date(date) } : {};
  };
  const newest = (items: BlogSummary[]) => items.map(changedOn).reduce((a, b) => ((b.lastModified?.getTime() ?? 0) > (a.lastModified?.getTime() ?? 0) ? b : a), {});
  const photos = (p: BlogSummary) => {
    const images = [p.bannerImage, p.coverImage].filter((i): i is string => Boolean(i)).map(xmlUrl);
    return images.length ? { images } : {};
  };

  return [
    ...STATIC_PATHS.map(([path, priority, changeFrequency]) => ({ url: xmlUrl(path), priority, changeFrequency })),
    ...categories.map((c) => ({ url: xmlUrl(`/category/${c.slug}`), priority: 0.8, changeFrequency: 'weekly' as const })),
    ...collections.map((c) => ({ url: xmlUrl(`/collections/${c.slug}`), priority: 0.7, changeFrequency: 'weekly' as const })),
    ...branches.map((b) => ({ url: xmlUrl(`/stores/${b.slug}`), priority: 0.7, changeFrequency: 'monthly' as const })),
    ...(posts.length ? [{ url: xmlUrl('/blog'), ...newest(posts), priority: 0.6, changeFrequency: 'weekly' as const }] : []),
    ...blogCategories.map((c) => ({
      url: xmlUrl(`/blog/category/${c.slug}`),
      ...newest(posts.filter((p) => p.categories.some((x) => x.slug === c.slug))),
      priority: 0.4,
      changeFrequency: 'weekly' as const,
    })),
    ...posts.map((p) => ({ url: xmlUrl(`/blog/${p.slug}`), ...changedOn(p), ...photos(p), priority: 0.5, changeFrequency: 'monthly' as const })),
    ...(gallery.length ? [{ url: xmlUrl('/gallery'), priority: 0.4, changeFrequency: 'monthly' as const }] : []),
    ...productSlugs.map((slug) => ({ url: xmlUrl(productHref(slug)), priority: 0.6, changeFrequency: 'weekly' as const })),
  ];
}
