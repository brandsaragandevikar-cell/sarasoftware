import { NextResponse } from 'next/server';
import { getProducts } from '@/lib/api/catalog';
import { clientIp, rateLimit } from '@/lib/security/rateLimit';
import { metalWithPurity } from '@/lib/utils/purity';

/** Live search suggestions for the header (safe product fields only). */
export async function GET(request: Request) {
  const limited = await rateLimit('api', `search:${clientIp(request.headers)}`);
  if (!limited.success) return NextResponse.json({ items: [] }, { status: 429 });

  const q = new URL(request.url).searchParams.get('q')?.trim().slice(0, 60) ?? '';
  if (q.length < 2) return NextResponse.json({ items: [] });

  const { items } = await getProducts({ search: q, limit: 6 });
  return NextResponse.json(
    {
      items: items.map((p) => ({
        name: p.name,
        slug: p.slug,
        image: p.images[0]?.url ?? null,
        meta: metalWithPurity(p.metal, p.purity),
      })),
    },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  );
}
