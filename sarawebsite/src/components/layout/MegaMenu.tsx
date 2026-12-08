'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { contentLinks, metalLinks, moreLinks, type NavData } from './nav';

type Panel = 'jewellery' | 'collections' | 'more' | null;

/** Desktop navigation with mega-menu panels (keyboard: Enter/Space toggles, Escape closes). */
export function MegaMenu({ nav }: { nav: NavData }) {
  const [open, setOpen] = useState<Panel>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const show = (panel: Panel) => {
    window.clearTimeout(closeTimer.current);
    setOpen(panel);
  };
  const hide = () => {
    closeTimer.current = window.setTimeout(() => setOpen(null), 120);
  };

  const trigger = (panel: Exclude<Panel, null>, label: string) => (
    <button
      type="button"
      aria-expanded={open === panel}
      aria-haspopup="true"
      onClick={() => setOpen(open === panel ? null : panel)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}
      className={cn('flex items-center gap-1 py-2 text-sm font-medium tracking-wide hover:text-primary', open === panel && 'text-primary')}
    >
      {label}
      <ChevronDown className={cn('h-4 w-4 transition-transform', open === panel && 'rotate-180')} aria-hidden />
    </button>
  );

  const panelClass =
    'absolute left-0 right-0 top-full border-t border-line bg-surface shadow-hover';

  return (
    <nav aria-label="Main" className="hidden lg:block" onMouseLeave={hide} onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}>
      <ul className="flex items-center gap-7">
        <li onMouseEnter={() => show('jewellery')}>{trigger('jewellery', 'Jewellery')}</li>
        <li onMouseEnter={() => show('collections')}>{trigger('collections', 'Collections')}</li>
        <li onMouseEnter={() => show(null)}>
          <Link href="/offers" className="py-2 text-sm font-medium tracking-wide hover:text-primary">
            Offers & Schemes
          </Link>
        </li>
        <li onMouseEnter={() => show(null)}>
          <Link href="/gold-rate-today" className="py-2 text-sm font-medium tracking-wide hover:text-primary">
            Gold Rate
          </Link>
        </li>
        <li onMouseEnter={() => show(null)}>
          <Link href="/stores" className="py-2 text-sm font-medium tracking-wide hover:text-primary">
            Our Stores
          </Link>
        </li>
        <li className="relative" onMouseEnter={() => show('more')}>
          {trigger('more', 'More')}
          {/* Small dropdown under "More" (the padding bridges the gap so hover is not lost). */}
          {open === 'more' && (
            <div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-5" onMouseEnter={() => show('more')}>
              <ul className="min-w-56 rounded-lg border border-line bg-surface py-2 shadow-hover">
                {[...moreLinks, ...contentLinks(nav)].map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      onClick={() => setOpen(null)}
                      className="block whitespace-nowrap px-5 py-2.5 text-sm transition-colors hover:bg-tint hover:text-primary"
                    >
                      {l.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      </ul>

      {open === 'jewellery' && (
        <div className={panelClass} onMouseEnter={() => show('jewellery')}>
          <div className="container-site grid grid-cols-12 gap-8 py-8">
            <div className="col-span-9">
              <p className="mb-4 text-xs font-medium uppercase tracking-[var(--tracking-wide)] text-gold-text">Shop by category</p>
              {nav.categories.length === 0 ? (
                <p className="text-sm text-ink-muted">Categories will appear here soon.</p>
              ) : (
                <ul className="grid grid-cols-4 gap-x-6 gap-y-4">
                  {nav.categories.map((c) => (
                    <li key={c.slug}>
                      <Link href={`/category/${c.slug}`} className="group flex items-center gap-3 text-sm hover:text-primary">
                        <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-line bg-muted">
                          {c.image && <Image src={c.image} alt="" fill sizes="44px" className="object-cover" />}
                        </span>
                        {c.name}
                      </Link>
                      {c.children && (
                        <ul className="mt-2 space-y-1.5 pl-14 text-[13px] text-ink-soft">
                          {c.children.map((child) => (
                            <li key={child.slug}>
                              <Link href={`/category/${child.slug}`} className="hover:text-primary">
                                {child.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="col-span-3 border-l border-line pl-8">
              <p className="mb-4 text-xs font-medium uppercase tracking-[var(--tracking-wide)] text-gold-text">Shop by metal</p>
              <ul className="space-y-3 text-sm">
                {metalLinks.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="hover:text-primary">
                      {l.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {open === 'collections' && (
        <div className={panelClass} onMouseEnter={() => show('collections')}>
          <div className="container-site py-8">
            {nav.collections.length === 0 ? (
              <p className="text-sm text-ink-muted">Collections will appear here soon.</p>
            ) : (
              <ul className="grid grid-cols-4 gap-4 text-sm">
                {nav.collections.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/collections/${c.slug}`} className="hover:text-primary">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/collections" className="mt-6 inline-block text-sm font-medium text-primary hover:underline">
              View all collections →
            </Link>
          </div>
        </div>
      )}

    </nav>
  );
}
