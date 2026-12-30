'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { CalendarCheck, X } from 'lucide-react';
import { site } from '@/config/site';
import { schemeLinks } from '@/config/schemes';
import { ButtonLink } from '@/components/ui';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { buildMobileMenu } from './mega-menu-groups';
import { MegaMenuGroupCard } from './MegaMenuGroupCard';
import { contentLinks, legacyLink, metalLinks, moreLinks, type NavData } from './nav';

/** The menu of phones and tablets, at the left edge, with accordion sections (native <details>, keyboard accessible). */
export function MobileMenu({ nav, onClose }: { nav: NavData; onClose: () => void }) {
  const jewellery = buildMobileMenu(nav.categories);

  // A tablet turned on its side has the wide menu: this one closes, or the page behind it would stay locked
  useEffect(() => {
    const wide = matchMedia('(min-width: 1024px)');
    const closeWhenWide = () => wide.matches && onClose();
    wide.addEventListener('change', closeWhenWide);
    return () => wide.removeEventListener('change', closeWhenWide);
  }, [onClose]);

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

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="lg:hidden" overlayClassName="lg:hidden">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <Image src={site.logo.full} alt={site.name} width={92} height={68} className="h-10 w-auto" />
          <SheetClose aria-label="Close menu" className="rounded-full p-2 text-primary">
            <X className="h-5 w-5" aria-hidden />
          </SheetClose>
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
      </SheetContent>
    </Sheet>
  );
}
