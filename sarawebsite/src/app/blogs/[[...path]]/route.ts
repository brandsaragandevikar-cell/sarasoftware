import type { NextRequest } from 'next/server';
import { findMovedArticle, getBlogCategories } from '@/lib/api/website';
import { oldBlogAddress } from '@/lib/content/old-blog';

/** Addresses of the blog on the old website (/blogs/...): lead to the same article or category here. */
export async function GET(request: NextRequest) {
  const { path, name, category } = oldBlogAddress(request.nextUrl.pathname, request.nextUrl.searchParams);
  const article = path ? await findMovedArticle(path) : null;
  if (article) return forward(article, 308);
  const slug = category ?? name;
  if (slug && (await getBlogCategories()).some((c) => c.slug === slug)) return forward(`/blog/category/${slug}`, 308);
  // Not for ever: the article may still be a draft
  return forward('/blog', 307);
}

// A relative address stays on the domain that the visitor used
const forward = (location: string, status: number) => new Response(null, { status, headers: { Location: location } });
