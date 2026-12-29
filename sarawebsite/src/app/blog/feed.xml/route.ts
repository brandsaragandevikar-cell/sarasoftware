import { connection } from 'next/server';
import { site } from '@/config/site';
import { getBlogPosts } from '@/lib/api/website';
import { feedXml } from '@/lib/content/feed';
import { siteUrl } from '@/lib/seo/jsonld';

/** RSS feed with the newest articles: https://.../blog/feed.xml */
export async function GET() {
  await connection(); // not at build time, when the backend may be away
  const { items } = await getBlogPosts(1, undefined, undefined, 50);
  const xml = feedXml({
    url: siteUrl(),
    title: `${site.name}: Blog`,
    description: 'Jewellery care tips, buying guides, bridal trends and stories from SARA Gandevikar Jewellers, Vadodara.',
    posts: items,
  });
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
