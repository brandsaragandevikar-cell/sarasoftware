import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

/**
 * On-demand refresh webhook for the CMS / backend.
 *   POST /api/revalidate
 *   Header: x-revalidate-secret: <REVALIDATE_SECRET>
 *   Body:   { "tags": ["products", "product:<slug>", "categories", "collections", "branches", "rates", "website"], "paths": ["/"] }
 */
const ALLOWED_TAG = /^(products|categories|collections|branches|rates|website|product:[a-zA-Z0-9&._-]+)$/;

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || request.headers.get('x-revalidate-secret') !== secret) {
    return NextResponse.json({ ok: false, message: 'Unauthorized' }, { status: 401 });
  }
  let body: { tags?: unknown; paths?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    // empty body = refresh everything below
  }
  const tags = Array.isArray(body.tags) ? body.tags.filter((t): t is string => typeof t === 'string' && ALLOWED_TAG.test(t)) : [];
  const paths = Array.isArray(body.paths) ? body.paths.filter((p): p is string => typeof p === 'string' && p.startsWith('/')) : [];

  if (tags.length === 0 && paths.length === 0) {
    revalidatePath('/', 'layout');
    return NextResponse.json({ ok: true, revalidated: 'all' });
  }
  tags.slice(0, 20).forEach((t) => revalidateTag(t));
  paths.slice(0, 20).forEach((p) => revalidatePath(p));
  return NextResponse.json({ ok: true, tags, paths });
}
