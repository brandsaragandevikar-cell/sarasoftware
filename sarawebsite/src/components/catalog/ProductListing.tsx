import Link from 'next/link';
import { X } from 'lucide-react';
import type { Facet, SearchResult } from '@/types';
import { ProductCard } from '@/components/cards';
import { ButtonLink, EmptyState, buttonClasses } from '@/components/ui';
import {
  SORTS,
  clearFilters,
  defaultSort,
  hasFilters,
  listingHref,
  toggleFilter,
  type ListFilter,
  type ListingQuery,
} from '@/lib/catalog/listing-query';
import { cn } from '@/lib/utils/cn';
import { formatRupees } from '@/lib/utils/format';
import { FilterPanel } from './FilterPanel';

const heading = 'mb-3 font-body text-sm font-semibold uppercase tracking-wide text-ink';

/** A filter group and how its values are written in the address. */
function target(facet: Facet, value: string): { key: ListFilter; value: string } {
  if (facet.key.startsWith('attributes.')) return { key: 'attributes', value: `${facet.key.slice('attributes.'.length)}:${value}` };
  return { key: facet.key as ListFilter, value: facet.key === 'brand' ? value : value.toLowerCase() };
}

/** Text of a chosen filter that has no products left and is therefore missing from the counts. */
function fallbackLabel(value: string): string {
  const text = value.includes(':') ? value.slice(value.indexOf(':') + 1) : value;
  if (text === '92.5') return 'Silver Ornaments';
  if (/^\d+k$/.test(text)) return text.toUpperCase();
  return text.charAt(0).toUpperCase() + text.slice(1).replace(/[_-]/g, ' ');
}

type Chip = { label: string; href: string };

/** The chosen filters, each with the address that removes it. */
function activeChips(basePath: string, query: ListingQuery, facets: Facet[]): Chip[] {
  const labels = new Map<string, string>();
  for (const facet of facets) {
    for (const v of facet.values) {
      const t = target(facet, v.value);
      labels.set(`${t.key}|${t.value.toLowerCase()}`, t.key === 'attributes' ? `${facet.label}: ${v.label}` : v.label);
    }
  }
  const keys: ListFilter[] = ['category', 'metal', 'purity', 'attributes', 'brand', 'availability'];
  const chips = keys.flatMap((key) =>
    query[key].map((value) => ({
      label: labels.get(`${key}|${value.toLowerCase()}`) ?? fallbackLabel(value),
      href: listingHref(basePath, toggleFilter(query, key, value)),
    })),
  );
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const label =
      query.minPrice !== undefined && query.maxPrice !== undefined
        ? `${formatRupees(query.minPrice)} – ${formatRupees(query.maxPrice)}`
        : query.minPrice !== undefined
          ? `From ${formatRupees(query.minPrice)}`
          : `Up to ${formatRupees(query.maxPrice!)}`;
    chips.push({ label, href: listingHref(basePath, { ...query, minPrice: undefined, maxPrice: undefined, page: 1 }) });
  }
  return chips;
}

/** Price boxes as a plain form, so they work without JavaScript. The other filters travel as hidden fields. */
function PriceFilter({ basePath, query, range }: { basePath: string; query: ListingQuery; range: { min: number; max: number } }) {
  const rest = new URLSearchParams(listingHref('', { ...query, minPrice: undefined, maxPrice: undefined, page: 1 }).replace(/^\?/, ''));
  const input = 'h-10 w-full min-w-0 rounded-md border border-line-strong bg-surface px-2 text-sm';
  return (
    <form action={basePath} role="group" aria-label="Price range">
      <h2 className={heading}>Price</h2>
      {[...rest].map(([name, value], i) => (
        <input key={i} type="hidden" name={name} value={value} />
      ))}
      <div className="flex items-center gap-2">
        <input
          name="minPrice"
          type="number"
          min={0}
          inputMode="numeric"
          aria-label="Lowest price in rupees"
          placeholder={`₹${Math.floor(range.min)}`}
          defaultValue={query.minPrice}
          key={`min-${query.minPrice}`}
          className={input}
        />
        <span aria-hidden>–</span>
        <input
          name="maxPrice"
          type="number"
          min={0}
          inputMode="numeric"
          aria-label="Highest price in rupees"
          placeholder={`₹${Math.ceil(range.max)}`}
          defaultValue={query.maxPrice}
          key={`max-${query.maxPrice}`}
          className={input}
        />
      </div>
      <button type="submit" className={buttonClasses('outline', 'sm', 'mt-3')}>
        Apply price
      </button>
      <p className="mt-2 text-xs text-ink-muted">Designs with “Price on request” are left out.</p>
    </form>
  );
}

/** Filters with counts + chosen filters + sort + product grid + pages, all driven by the page address. */
export function ProductListing({
  result,
  basePath,
  query,
  hide = [],
  subcategories = [],
  emptyTitle = 'No jewellery here yet',
}: {
  result: SearchResult;
  basePath: string;
  query: ListingQuery;
  /** Filter groups that make no sense on this page (the category filter on a category page). */
  hide?: string[];
  subcategories?: { name: string; slug: string }[];
  emptyTitle?: string;
}) {
  const facets = result.facets.filter((f) => !hide.includes(f.key));
  const chips = activeChips(basePath, query, facets);
  const filtered = hasFilters(query);
  const sort = query.sort ?? defaultSort(query);
  const priced = result.price !== null;
  const sorts = SORTS.filter((s) => (s.value !== 'relevance' || query.q) && (!s.value.startsWith('price') || priced || sort === s.value));
  const clearHref = listingHref(basePath, clearFilters(query));

  return (
    <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
      <FilterPanel active={chips.length}>
        {subcategories.length > 0 && (
          <nav aria-label="Sub-categories">
            <h2 className={heading}>Type</h2>
            <ul className="flex flex-wrap gap-2">
              {subcategories.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/category/${c.slug}`}
                    className="inline-block rounded-full border border-line-strong px-3 py-1.5 text-sm text-ink-soft transition-colors hover:border-primary hover:text-primary"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {facets.map((facet) => (
          <div key={facet.key} role="group" aria-label={facet.label}>
            <h2 className={heading}>{facet.label}</h2>
            <ul className="flex flex-wrap gap-2">
              {facet.values.map((v) => {
                const t = target(facet, v.value);
                const active = query[t.key].some((x) => x.toLowerCase() === t.value.toLowerCase());
                return (
                  <li key={v.value}>
                    <Link
                      href={listingHref(basePath, toggleFilter(query, t.key, t.value))}
                      aria-current={active ? 'true' : undefined}
                      rel="nofollow"
                      prefetch={false}
                      scroll={false}
                      className={cn(
                        'inline-block rounded-full border px-3 py-1.5 text-sm transition-colors',
                        active ? 'border-primary bg-primary text-on-primary' : 'border-line-strong text-ink-soft hover:border-primary hover:text-primary',
                      )}
                    >
                      {v.label} <span className={active ? 'opacity-80' : 'text-ink-muted'}>({v.count})</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {(result.price || query.minPrice !== undefined || query.maxPrice !== undefined) && (
          <PriceFilter basePath={basePath} query={query} range={result.price ?? { min: 0, max: 0 }} />
        )}
      </FilterPanel>

      <div>
        {chips.length > 0 && (
          <ul aria-label="Chosen filters" className="mb-4 flex flex-wrap items-center gap-2">
            {chips.map((c) => (
              <li key={c.label}>
                <Link
                  href={c.href}
                  rel="nofollow"
                  prefetch={false}
                  scroll={false}
                  aria-label={`Remove filter ${c.label}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-tint px-3 py-1.5 text-sm text-primary hover:bg-primary hover:text-on-primary"
                >
                  {c.label} <X className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </li>
            ))}
            <li>
              <Link href={clearHref} rel="nofollow" prefetch={false} scroll={false} className="px-2 py-1.5 text-sm text-primary hover:underline">
                Clear all
              </Link>
            </li>
          </ul>
        )}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted" role="status">
            {result.unavailable ? '' : `${result.total} design${result.total === 1 ? '' : 's'}`}
          </p>
          <nav aria-label="Sort" className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-muted">Sort:</span>
            {sorts.map((s) => (
              <Link
                key={s.value}
                rel="nofollow"
                prefetch={false}
                scroll={false}
                aria-current={sort === s.value ? 'true' : undefined}
                href={listingHref(basePath, { ...query, sort: s.value, page: 1 })}
                className={cn('rounded-md px-2 py-1', sort === s.value ? 'bg-tint font-medium text-primary' : 'text-ink-soft hover:text-primary')}
              >
                {s.label}
              </Link>
            ))}
          </nav>
        </div>

        {result.items.length === 0 ? (
          result.unavailable ? (
            <EmptyState
              title="We could not load the jewellery"
              description="Please try again in a moment, or ask us on WhatsApp."
              action={
                <a href={listingHref(basePath, query)} className={buttonClasses()}>
                  Try again
                </a>
              }
            />
          ) : filtered || query.page > 1 ? (
            <EmptyState
              title="No design matches these filters"
              description="Remove a filter to see more jewellery."
              action={<ButtonLink href={clearHref}>Clear filters</ButtonLink>}
            />
          ) : (
            <EmptyState
              title={emptyTitle}
              description="New designs are added regularly. Ask us on WhatsApp or visit a showroom to see the full range."
              action={<ButtonLink href="/book-appointment">Book a Showroom Visit</ButtonLink>}
            />
          )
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
                    href={listingHref(basePath, { ...query, page: n })}
                    aria-label={`Page ${n}`}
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
