import type { NextRequest } from 'next/server';
import { GET as blog } from '@/app/blogs/[[...path]]/route';
import { findProductByCode } from '@/lib/api/catalog';
import { oldShopAddress } from '@/lib/content/old-shop';
import { productHref } from '@/lib/utils/urls';

/**
 * Addresses of the old website: /index.php?route=..., and its short names (/bangle, /about_us), which next.config.ts sends here.
 * A product leads to its page as soon as it is on this website, until then to its category.
 */
export async function GET(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (searchParams.get('route')?.startsWith('journal3/blog')) return blog(request);
  const old = oldShopAddress(pathname, searchParams);
  if (!old) return new Response('This page does not exist any more.', { status: 404 });
  if (!old.code) return forward(old.to, old.known);
  const { slug, answered } = await findProductByCode(old.code);
  // Without an answer nobody knows if the product is here: Google should ask again
  return slug ? forward(productHref(slug), true) : forward(old.to, answered);
}

// A relative address stays on the domain that the visitor used. One hour: a product that is added later gets its visitors
const forward = (location: string, permanent: boolean) =>
  new Response(null, { status: permanent ? 308 : 307, headers: { Location: location, ...(permanent ? { 'Cache-Control': 'public, max-age=3600' } : {}) } });
