'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';

type Suggestion = { name: string; slug: string; image: string | null; meta: string };

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/** Header search with debounced live suggestions (cached by TanStack Query). */
export function SearchBar({ autoFocus, onNavigate }: { autoFocus?: boolean; onNavigate?: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const term = useDebounced(q.trim());

  const { data, isFetching } = useQuery({
    queryKey: ['search', term],
    enabled: term.length >= 2,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal });
      if (!res.ok) return [] as Suggestion[];
      return ((await res.json()) as { items: Suggestion[] }).items;
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    onNavigate?.();
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <div className="relative">
      <form role="search" onSubmit={submit} className="flex items-center gap-2 rounded-full border border-line-strong bg-body px-4">
        <Search className="h-4 w-4 text-ink-muted" aria-hidden />
        <label htmlFor="site-search" className="sr-only">
          Search jewellery
        </label>
        <input
          id="site-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search rings, necklaces, bangles…"
          autoFocus={autoFocus}
          autoComplete="off"
          className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-ink-muted"
        />
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-ink-muted" aria-hidden />}
      </form>
      {term.length >= 2 && data && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-lg border border-line bg-surface shadow-hover">
          {data.length === 0 ? (
            <p className="px-4 py-3 text-sm text-ink-muted">No matching jewellery yet. Press Enter to search.</p>
          ) : (
            <ul>
              {data.map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/product/${s.slug}`}
                    onClick={onNavigate}
                    className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-tint"
                  >
                    <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-muted">
                      {s.image && <Image src={s.image} alt="" fill sizes="40px" className="object-cover" />}
                    </span>
                    <span>
                      <span className="block text-ink">{s.name}</span>
                      {s.meta && <span className="block text-xs text-ink-muted">{s.meta}</span>}
                    </span>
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
