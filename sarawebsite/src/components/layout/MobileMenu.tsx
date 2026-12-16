'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CalendarCheck, X } from 'lucide-react';
import { site } from '@/config/site';
import { schemeLinks } from '@/config/schemes';
import { ButtonLink } from '@/components/ui';
import { buildMobileMenu } from './mega-menu-groups';
import { MegaMenuGroupCard } from './MegaMenuGroupCard';
import { contentLinks, legacyLink, metalLinks, moreLinks, type NavData } from './nav';

/**
 * Slide-in drawer with accordion sections (native <details>, keyboard accessible).
 * Rendered into <body> through a portal: the sticky header's backdrop blur would otherwise
 * confine this fixed overlay to the header's own height.
 */
export function MobileMenu({ nav, open, onClose }: { nav: NavData; open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const jewellery = buildMobileMenu(nav.categories);

  const section = (title: string, content: ReactNode) => (
    <details className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-lg text-primary transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      {content}
    </details>
  );

  const group = (title: string, links: { name: string; href: string }[]) =>
    section(
      title,
      <ul className="space-y-3 px-5 pb-4 text-sm text-ink-soft">
        {links.length === 0 && <li className="text-ink-muted">Coming soon</li>}
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} onClick={onClose} className="block hover:text-primary">
              {l.name}
            </Link>
          </li>
        ))}
      </ul>,
    );

  const directLink = (l: { name: string; href: string }) => (
    <Link key={l.href} href={l.href} onClick={onClose} className="border-b border-line px-5 py-4 font-medium hover:text-primary">
      {l.name}
    </Link>
  );

  return createPortal(
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
      <button type="button" aria-label="Close menu" className="absolute inset-0 bg-[var(--bg-overlay)]" onClick={onClose} />
      <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col overflow-y-auto bg-surface shadow-hover">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <Image src={site.logo.full} alt={site.name} width={92} height={68} className="h-10 w-auto" />
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close menu" className="rounded-full p-2 text-primary">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {section(
          'Jewellery',
          <div className="space-y-4 px-5 pb-5">
            {jewellery.length === 0 && <p className="text-sm text-ink-muted">Coming soon</p>}
            {jewellery.map((g) => (
              <MegaMenuGroupCard key={g.title} group={g} onNavigate={onClose} touch />
            ))}
          </div>,
        )}
        {group('Shop by Metal', metalLinks)}
        {group(
          'Collections',
          nav.collections.map((c) => ({ name: c.name, href: `/collections/${c.slug}` })),
        )}
        {group('Offers & Schemes', schemeLinks)}
        {directLink(legacyLink)}
        {group('Our Stores', [
          ...nav.branches.map((b) => ({ name: b.name, href: `/stores/${b.slug}` })),
          { name: 'All stores', href: '/stores' },
        ])}
        {[
          { name: 'Wishlist', href: '/wishlist' },
          ...moreLinks,
          ...contentLinks(nav),
        ].map(directLink)}
        <div className="space-y-2.5 p-5">
          <ButtonLink href="/schemes/suvarna-samruddhi#enroll" variant="outline" className="w-full" onClick={onClose}>
            My Gold SIP (Login / Register)
          </ButtonLink>
          <ButtonLink href="/book-appointment" className="w-full" onClick={onClose}>
            <CalendarCheck className="h-4 w-4" aria-hidden /> Book Appointment
          </ButtonLink>
        </div>
      </div>
    </div>,
    document.body,
  );
}
