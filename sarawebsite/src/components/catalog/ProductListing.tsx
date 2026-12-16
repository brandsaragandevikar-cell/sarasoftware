import Link from 'next/link';
import type { Paginated, ProductSummary } from '@/types';
import { ProductCard } from '@/components/cards';
import { ButtonLink, EmptyState } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

export const METALS = ['Gold', 'Silver', 'Platinum'];
export const PURITIES = ['24K', '22K', '18K', '14K', '92.5'];
export const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'featured', label: 'Featured' },
  { value: 'name_asc', label: 'Name A–Z' },
] as const;

type Params = Record<string, string | undefined>;

function hrefWith(basePath: string, params: Params, change: Params): string {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...change })) if (v) next.set(k, v);
  const qs = next.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Filter sidebar + sort + product grid + pagination, driven entirely by URL parameters (SEO friendly, no JS needed). */
export function ProductListing({
  result,
  basePath,
  params,
  emptyTitle = 'No jewellery here yet',
}: {
  result: Paginated<ProductSummary>;
  basePath: string;
  params: Params;
  emptyTitle?: string;
}) {
  const chip = (label: string, key: string, value: string) => {
    const active = params[key]?.toLowerCase() === value.toLowerCase();
    return (
      <li key={value}>
        <Link
          href={hrefWith(basePath, params, { [key]: active ? undefined : value.toLowerCase(), page: undefined })}
          aria-current={active ? 'true' : undefined}
          rel="nofollow"
          className={cn(
            'inline-block rounded-full border px-3 py-1.5 text-sm transition-colors',
            active ? 'border-primary bg-primary text-on-primary' : 'border-line-strong text-ink-soft hover:border-primary hover:text-primary',
          )}
        >
          {label}
        </Link>
      </li>
    );
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <aside aria-label="Filters" className="space-y-6">
        <div>
          <h2 className="mb-3 font-body text-sm font-semibold uppercase tracking-wide text-ink">Metal</h2>
          <ul className="flex flex-wrap gap-2">{METALS.map((m) => chip(m, 'metal', m))}</ul>
        </div>
        <div>
          <h2 className="mb-3 font-body text-sm font-semibold uppercase tracking-wide text-ink">Purity</h2>
          <ul className="flex flex-wrap gap-2">{PURITIES.map((p) => chip(p === '92.5' ? 'Silver Ornaments' : p, 'purity', p))}</ul>
        </div>
        {(params.metal || params.purity) && (
          <Link href={hrefWith(basePath, params, { metal: undefined, purity: undefined, page: undefined })} className="text-sm text-primary hover:underline">
            Clear filters
          </Link>
        )}
      </aside>

      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">
            {result.total} design{result.total === 1 ? '' : 's'}
          </p>
          <nav aria-label="Sort" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-muted">Sort:</span>
            {SORTS.map((s) => {
              const active = (params.sort ?? 'newest') === s.value;
              return (
                <Link
                  key={s.value}
                  rel="nofollow"
                  href={hrefWith(basePath, params, { sort: s.value === 'newest' ? undefined : s.value, page: undefined })}
                  className={cn('rounded-md px-2 py-1', active ? 'bg-tint font-medium text-primary' : 'text-ink-soft hover:text-primary')}
                >
                  {s.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {result.items.length === 0 ? (
          <EmptyState
            title={emptyTitle}
            description="New designs are added regularly. Ask us on WhatsApp or visit a showroom to see the full range."
            action={<ButtonLink href="/book-appointment">Book a Showroom Visit</ButtonLink>}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
            {result.items.map((p, i) => (
              <ProductCard key={p.slug} product={p} priority={i < 4} />
            ))}
          </div>
        )}

        {result.totalPages > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-2">
            {Array.from({ length: result.totalPages }, (_, i) => i + 1)
              .filter((n) => n === 1 || n === result.totalPages || Math.abs(n - result.page) <= 2)
              .map((n, idx, arr) => (
                <span key={n} className="flex items-center gap-2">
                  {idx > 0 && n - arr[idx - 1] > 1 && <span className="text-ink-muted">…</span>}
                  <Link
                    href={hrefWith(basePath, params, { page: n === 1 ? undefined : String(n) })}
                    aria-current={n === result.page ? 'page' : undefined}
                    className={cn(
                      'flex h-10 min-w-10 items-center justify-center rounded-md border px-3 text-sm',
                      n === result.page ? 'border-primary bg-primary text-on-primary' : 'border-line-strong hover:border-primary hover:text-primary',
                    )}
                  >
                    {n}
                  </Link>
                </span>
              ))}
          </nav>
        )}
      </div>
    </div>
  );
}

/** Reads list-page search params safely. */
export function listingParams(sp: Record<string, string | string[] | undefined>) {
  const get = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.slice(0, 60) || undefined;
  };
  const page = Math.max(1, Math.min(500, parseInt(get('page') ?? '1', 10) || 1));
  const sort = SORTS.some((s) => s.value === get('sort')) ? (get('sort') as 'newest' | 'featured' | 'name_asc') : undefined;
  const metal = METALS.find((m) => m.toLowerCase() === get('metal')?.toLowerCase())?.toLowerCase();
  const purity = PURITIES.find((p) => p.toLowerCase() === get('purity')?.toLowerCase());
  return { page, sort, metal, purity, q: get('q') };
}
