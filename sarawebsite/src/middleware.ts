import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { createStartRefresh } from '@/lib/start-refresh';

const apiBase = (process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');

const refreshAfterStart = createStartRefresh({
  backendIsUp: async () => (await fetch(`${apiBase}/products?limit=1`, { cache: 'no-store', signal: AbortSignal.timeout(20_000) })).ok,
  // This server itself, not the public address
  clearPages: async () =>
    (
      await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/api/revalidate`, {
        method: 'POST',
        headers: { 'x-revalidate-secret': process.env.REVALIDATE_SECRET ?? '' },
        signal: AbortSignal.timeout(5_000),
      })
    ).ok,
});

/** Clears the pages of the last deploy on the first visit after the server starts. See lib/start-refresh.ts. */
export async function middleware(_request: NextRequest, event: NextFetchEvent) {
  if (process.env.NODE_ENV === 'production' && process.env.REVALIDATE_SECRET) {
    await refreshAfterStart((job) => event.waitUntil(job));
  }
  return NextResponse.next();
}

// Pages only: not the API, Next.js files, images or other files
export const config = { matcher: ['/((?!api/|_next/|.*\\..*).*)', '/sitemap.xml'] };
