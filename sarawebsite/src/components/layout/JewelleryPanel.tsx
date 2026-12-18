import Image from 'next/image';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Gem, ShieldCheck, Star } from 'lucide-react';
import { site } from '@/config/site';
import { buildMegaMenu } from './mega-menu-groups';
import { MegaMenuGroupCard } from './MegaMenuGroupCard';
import { metalLinks, type NavCategory } from './nav';

const trustPoints = [
  { icon: Gem, text: 'BIS 916 HUID Gold Jewellery' },
  { icon: Gem, text: 'Certified Natural Diamond Jewellery' },
  { icon: ShieldCheck, text: `Trusted Since ${site.foundingYear}` },
  { icon: Star, text: 'Exceptional After-Sales Service' },
];

/** Content of the "Jewellery" mega menu: grouped categories, metals, trust strip and banner. */
export function JewelleryPanel({ categories, onNavigate }: { categories: NavCategory[]; onNavigate: () => void }) {
  const columns = buildMegaMenu(categories);
  // Height of the longest first group (heading + 28px per link), so the second row of headings lines up
  const firstRow = 70 + 28 * Math.max(0, ...columns.map(([g]) => g.items.reduce((n, i) => n + 1 + (i.children?.length ?? 0), 0)));

  return (
    <div className="max-h-[calc(100dvh-9.5rem)] overflow-y-auto overscroll-contain">
      <div className="container-site py-4">
        <div className="flex gap-6">
          <div className="flex min-w-0 flex-1 flex-col justify-between gap-4">
            {columns.length === 0 ? (
              <p className="text-sm text-ink-muted">Categories will appear here soon.</p>
            ) : (
              <div className="grid grid-cols-4 divide-x divide-line" style={{ '--first-row': `${firstRow}px` } as CSSProperties}>
                {columns.map((groups) => (
                  <div key={groups[0].title} className="space-y-4 px-3 first:pl-0 last:pr-0 xl:px-5">
                    {groups.map((group) => (
                      <MegaMenuGroupCard
                        key={group.title}
                        group={group}
                        onNavigate={onNavigate}
                        // On tall screens the first groups share one height, so the second row of headings lines up.
                        className="[@media(min-height:850px)]:first:min-h-[var(--first-row)]"
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3">
              <p className="text-xs font-medium uppercase tracking-[var(--tracking-wide)] text-gold-text">Shop by metal</p>
              <ul className="flex flex-wrap gap-2 text-sm">
                {metalLinks.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      onClick={onNavigate}
                      className="block rounded-full border border-gold/60 px-4 py-1 transition-colors hover:border-primary hover:bg-primary hover:text-on-primary"
                    >
                      {l.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="relative hidden w-[280px] shrink-0 overflow-hidden rounded-md border border-gold/60 xl:block">
            <Image
              src="/images/megamenu/banner.webp"
              alt="Bride in gold jewellery: Timeless Elegance in Every Piece"
              fill
              unoptimized
              className="object-cover object-bottom"
            />
          </div>
        </div>

        <ul className="mt-4 grid grid-cols-4 divide-x divide-primary/30 rounded-md bg-primary/10 py-3 text-primary-dark">
          {trustPoints.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center justify-center gap-2.5 px-3 text-xs font-medium xl:text-sm">
              <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
