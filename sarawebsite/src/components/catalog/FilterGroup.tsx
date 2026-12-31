import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { FilterCheck } from './FilterCheck';

/** One group of filters that the visitor opens and closes. It is a part of HTML itself, so it needs no JavaScript. */
export function FilterGroup({ title, chosen = 0, clearHref, children }: { title: string; chosen?: number; clearHref?: string; children: ReactNode }) {
  return (
    <details open className="group/filter relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <h2 className="font-body text-sm font-semibold uppercase tracking-wide text-ink">{title}</h2>
        {chosen > 0 && (
          <span className="rounded-full bg-primary px-2 text-xs text-on-primary group-open/filter:hidden">
            {chosen}
            <span className="sr-only"> chosen</span>
          </span>
        )}
        <ChevronDown className="ml-auto h-4 w-4 shrink-0 text-ink-muted transition-transform group-open/filter:rotate-180" aria-hidden />
      </summary>
      {/* Beside the title, but not in it: the title itself is a button already */}
      {chosen > 0 && clearHref && (
        <Link
          href={clearHref}
          rel="nofollow"
          prefetch={false}
          scroll={false}
          aria-label={`Clear ${title}`}
          className="absolute right-10 top-3.5 text-xs font-medium uppercase leading-5 text-primary hover:underline"
        >
          Clear
        </Link>
      )}
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

/** A filter with a check box. It is a link, so it also works in a new tab and without JavaScript. */
export function FilterOption({ href, label, count, checked }: { href: string; label: string; count: number; checked: boolean }) {
  return (
    <Link
      href={href}
      aria-current={checked ? 'true' : undefined}
      rel="nofollow"
      prefetch={false}
      scroll={false}
      className="group flex items-center gap-3 py-1.5 text-sm text-ink-soft transition-colors hover:text-primary aria-[current]:font-medium aria-[current]:text-primary"
    >
      <FilterCheck checked={checked} />
      <span className="min-w-0">{label}</span>
      <span className="ml-auto text-xs font-normal text-ink-muted">({count})</span>
    </Link>
  );
}
