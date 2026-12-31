import Link from 'next/link';
import { X } from 'lucide-react';
import type { Facet, SearchResult } from '@/types';
import { ProductCard } from '@/components/cards';
import { Pagination } from '@/components/common/Pagination';
import { Button, buttonClasses, ButtonLink, EmptyState } from '@/components/ui';
import { Input } from '@/components/ui/input';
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
import { weightLabel, weightStops } from '@/lib/catalog/weight';
import { formatRupees } from '@/lib/utils/format';
import { FilterGroup, FilterOption } from './FilterGroup';
import { FilterPanel } from './FilterPanel';
import { WeightFilter } from './WeightFilter';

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

const withoutWeight = (query: ListingQuery): ListingQuery => ({ ...query, minWeight: undefined, maxWeight: undefined, page: 1 });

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
  const keys: ListFilter[] = ['category', 'metal', 'purity', 'attributes', 'brand', 'availability', 'branch'];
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
  if (query.minWeight !== undefined || query.maxWeight !== undefined) {
    chips.push({ label: `Net weight: ${weightLabel(query.minWeight, query.maxWeight)}`, href: listingHref(basePath, withoutWeight(query)) });
  }
  return chips;
}

/** Price boxes as a plain form, so they work without JavaScript. The other filters travel as hidden fields. */
function PriceFilter({ basePath, query, range }: { basePath: string; query: ListingQuery; range: { min: number; max: number } }) {
  const rest = new URLSearchParams(listingHref('', { ...query, minPrice: undefined, maxPrice: undefined, page: 1 }).replace(/^\?/, ''));
  return (
    <form action={basePath}>
      {[...rest].map(([name, value], i) => (
        <input key={i} type="hidden" name={name} value={value} />
      ))}
      <div className="flex items-center gap-2">
        <Input
          name="minPrice"
          type="number"
          min={0}
          inputMode="numeric"
          aria-label="Lowest price in rupees"
          placeholder={`₹${Math.floor(range.min)}`}
          defaultValue={query.minPrice}
          key={`min-${query.minPrice}`}
          className="h-10 min-w-0 px-2"
        />
        <span aria-hidden>–</span>
        <Input
          name="maxPrice"
          type="number"
          min={0}
          inputMode="numeric"
          aria-label="Highest price in rupees"
          placeholder={`₹${Math.ceil(range.max)}`}
          defaultValue={query.maxPrice}
          key={`max-${query.maxPrice}`}
          className="h-10 min-w-0 px-2"
        />
      </div>
      <Button type="submit" variant="outline" size="sm" className="mt-3">
        Apply price
      </Button>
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

  const weightChosen = query.minWeight !== undefined || query.maxWeight !== undefined;
  const stops = weightStops(result.weight, query.minWeight, query.maxWeight);

  const group = (facet: Facet) => {
    const options = facet.values.map((v) => {
      const t = target(facet, v.value);
      return { ...v, ...t, checked: query[t.key].some((x) => x.toLowerCase() === t.value.toLowerCase()) };
    });
    const chosen = options.filter((o) => o.checked);
    const cleared = chosen.reduce((q, o) => toggleFilter(q, o.key, o.value), query);
    return (
      <FilterGroup key={facet.key} title={facet.label} chosen={chosen.length} clearHref={listingHref(basePath, cleared)}>
        <ul>
          {options.map((o) => (
            <li key={o.value}>
              <FilterOption href={listingHref(basePath, toggleFilter(query, o.key, o.value))} label={o.label} count={o.count} checked={o.checked} />
            </li>
          ))}
        </ul>
      </FilterGroup>
    );
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
      <FilterPanel active={chips.length}>
        {subcategories.length > 0 && (
          <FilterGroup title="Type">
            <ul>
              {subcategories.map((c) => (
                <li key={c.slug}>
                  <Link href={`/category/${c.slug}`} className="block py-1.5 text-sm text-ink-soft transition-colors hover:text-primary">
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </FilterGroup>
        )}
        {facets.filter((f) => f.key === 'category').map(group)}
        {(stops.length > 2 || weightChosen) && (
          <FilterGroup title="Net weight" chosen={weightChosen ? 1 : 0} clearHref={listingHref(basePath, withoutWeight(query))}>
            {stops.length > 1 ? (
              <WeightFilter basePath={basePath} query={query} stops={stops} />
            ) : (
              <p className="text-sm text-ink-muted">This list has no other weights.</p>
            )}
          </FilterGroup>
        )}
        {facets.filter((f) => f.key !== 'category').map(group)}
        {(result.price || query.minPrice !== undefined || query.maxPrice !== undefined) && (
          <FilterGroup title="Price">
            <PriceFilter basePath={basePath} query={query} range={result.price ?? { min: 0, max: 0 }} />
          </FilterGroup>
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

        <Pagination pages={result} noun="design" href={(page) => listingHref(basePath, { ...query, page })} />
      </div>
    </div>
  );
}
