'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { schemeLinks } from '@/config/schemes';
import { JewelleryPanel } from './JewelleryPanel';
import type { NavData } from './nav';

type Panel = 'jewellery' | 'collections' | 'schemes' | null;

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
      className={cn(
        'flex items-center gap-1 py-2 text-sm font-medium tracking-wide hover:text-primary',
        open === panel && 'text-primary',
        panel === 'jewellery' && '-mx-2 h-full px-2 xl:-mx-4 xl:px-4',
        panel === 'jewellery' && open === panel && 'bg-linear-to-b from-gold-light to-gold-light/50 text-primary-dark hover:text-primary-dark',
      )}
    >
      {label}
      <ChevronDown className={cn('h-4 w-4 transition-transform', open === panel && 'rotate-180')} aria-hidden />
    </button>
  );

  const panelClass =
    'absolute left-0 right-0 top-full border-t border-line bg-surface shadow-hover';

  return (
    <nav aria-label="Main" className="hidden self-stretch lg:block" onMouseLeave={hide} onKeyDown={(e) => e.key === 'Escape' && setOpen(null)}>
      <ul className="flex h-full items-center gap-7">
        <li className="h-full" onMouseEnter={() => show('jewellery')}>{trigger('jewellery', 'Jewellery')}</li>
        <li onMouseEnter={() => show('collections')}>{trigger('collections', 'Collections')}</li>
        <li className="relative" onMouseEnter={() => show('schemes')}>
          {trigger('schemes', 'Offers & Schemes')}
          {open === 'schemes' && (
            <div className="absolute left-1/2 top-full z-10 w-80 -translate-x-1/2 pt-3" onMouseEnter={() => show('schemes')}>
              <ul className="overflow-hidden rounded-lg border border-line bg-surface py-2 shadow-hover">
                {schemeLinks.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      onClick={() => setOpen(null)}
                      className="block px-5 py-3 text-sm hover:bg-tint hover:text-primary"
                    >
                      {l.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
      </ul>

      {open === 'jewellery' && (
        <div className={panelClass} onMouseEnter={() => show('jewellery')}>
          <JewelleryPanel categories={nav.categories} onNavigate={() => setOpen(null)} />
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
