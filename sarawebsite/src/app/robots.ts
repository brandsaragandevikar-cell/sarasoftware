import type { MetadataRoute } from 'next';
import { absoluteUrl, siteUrl } from '@/lib/seo/jsonld';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/wishlist', '/search?q='] }],
    sitemap: absoluteUrl('/sitemap.xml'),
    host: siteUrl(),
  };
}
