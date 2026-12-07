'use client';

import { useSyncExternalStore } from 'react';

/** Wishlist stored in the browser (localStorage). Only public product fields are kept. */
export type WishlistItem = { slug: string; name: string; sku?: string; image?: string; meta?: string };

const KEY = 'sara-wishlist';
const listeners = new Set<() => void>();
let cache: WishlistItem[] | null = null;
const EMPTY: WishlistItem[] = [];

function read(): WishlistItem[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    cache = Array.isArray(parsed) ? parsed.slice(0, 100) : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(items: WishlistItem[]) {
  cache = items;
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* storage full or unavailable */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useWishlist() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    items,
    has: (slug: string) => items.some((i) => i.slug === slug),
    toggle: (item: WishlistItem) =>
      write(items.some((i) => i.slug === item.slug) ? items.filter((i) => i.slug !== item.slug) : [item, ...items]),
    remove: (slug: string) => write(items.filter((i) => i.slug !== slug)),
    clear: () => write([]),
  };
}
