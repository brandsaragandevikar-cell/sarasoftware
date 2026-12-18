'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { SafeImage } from '@/components/common/SafeImage';
import { cn } from '@/lib/utils/cn';
import { productHref } from '@/lib/utils/urls';

type Suggestions = {
  items: { name: string; slug: string; image: string | null; meta: string }[];
  categories: { name: string; slug: string; count: number }[];
};

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/**
 * Search box with live suggestions. Requests wait until typing pauses; TanStack Query cancels the old request
 * and shows only the answer for the current words. Keys: arrows choose, Enter opens or searches, Escape closes.
 */
export function SearchBar({ autoFocus, onNavigate, initial = '' }: { autoFocus?: boolean; onNavigate?: () => void; initial?: string }) {
  const router = useRouter();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = useDebounced(q.trim());

  const { data, isFetching, isError } = useQuery({
    queryKey: ['search', term],
    enabled: open && term.length >= 2,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<Suggestions> => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal });
      if (!res.ok) throw new Error('Suggestions are not available');
      return (await res.json()) as Suggestions;
    },
  });

  const options = [
    ...(data?.categories ?? []).map((c) => ({ key: `c-${c.slug}`, href: `/category/${c.slug}`, category: c, product: null })),
    ...(data?.items ?? []).map((p) => ({ key: `p-${p.slug}`, href: productHref(p.slug), category: null, product: p })),
  ];
  const listOpen = open && q.trim().length >= 2 && term.length >= 2 && Boolean(data || isError);

  useEffect(() => setActive(-1), [term]);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    onNavigate?.();
    router.push(href);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && listOpen) {
      e.preventDefault();
      setOpen(false);
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length > 0) {
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      // -1 is the text box itself
      setActive((i) => ((i + 1 + step + options.length + 1) % (options.length + 1)) - 1);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (listOpen && active >= 0 && options[active]) return go(options[active].href);
    if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div
      ref={box}
      className="relative"
      onBlur={(e) => {
        if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <form role="search" onSubmit={submit} className="flex items-center gap-2 rounded-full border border-line-strong bg-body px-4">
        <Search className="h-4 w-4 text-ink-muted" aria-hidden />
        <label htmlFor={`${id}-input`} className="sr-only">
          Search jewellery
        </label>
        <input
          id={`${id}-input`}
          type="search"
          role="combobox"
          aria-expanded={listOpen && options.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={listOpen && active >= 0 ? `${id}-${active}` : undefined}
          value={q}
          maxLength={60}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search rings, necklaces, bangles…"
          autoFocus={autoFocus}
          autoComplete="off"
          className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-ink-muted"
        />
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-ink-muted" aria-hidden />}
      </form>
      {listOpen && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70dvh] overflow-y-auto rounded-lg border border-line bg-surface shadow-hover">
          {options.length === 0 ? (
            <p className="px-4 py-3 text-sm text-ink-muted" role="status">
              {isError ? 'Suggestions are not available right now. Press Enter to search.' : 'No matching jewellery. Check the spelling or try another word.'}
            </p>
          ) : (
            <ul id={`${id}-list`} role="listbox" aria-label="Suggestions">
              {options.map((o, i) => (
                <li key={o.key} id={`${id}-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)}>
                  <Link
                    href={o.href}
                    tabIndex={-1}
                    onClick={() => {
                      setOpen(false);
                      onNavigate?.();
                    }}
                    className={cn('flex items-center gap-3 px-4 py-2.5 text-sm', i === active && 'bg-tint')}
                  >
                    {o.product ? (
                      <>
                        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-muted">
                          <SafeImage src={o.product.image ?? undefined} alt="" fill sizes="40px" className="object-cover" />
                        </span>
                        <span>
                          <span className="block text-ink">{o.product.name}</span>
                          {o.product.meta && <span className="block text-xs text-ink-muted">{o.product.meta}</span>}
                        </span>
                      </>
                    ) : (
                      <span className="text-ink">
                        {o.category!.name} <span className="text-ink-muted">in Categories ({o.category!.count})</span>
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
