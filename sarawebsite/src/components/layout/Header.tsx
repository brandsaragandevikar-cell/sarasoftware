'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CalendarCheck, Heart, MapPin, Menu, Search } from 'lucide-react';
import { site } from '@/config/site';
import { cn } from '@/lib/utils/cn';
import { ButtonLink } from '@/components/ui';
import { MegaMenu } from './MegaMenu';
import { MobileMenu } from './MobileMenu';
import { SearchBar } from './SearchBar';
import type { NavData } from './nav';

export function Header({ nav }: { nav: NavData }) {
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  return (
    <header className={cn('sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur transition-shadow', compact && 'shadow-header')}>
      <div
        className={cn(
          'container-site flex items-center justify-between gap-4 transition-[height] duration-200',
          compact ? 'h-[var(--header-height-compact)]' : 'h-[var(--header-height)]',
        )}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-md p-2 text-primary lg:hidden"
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-6 w-6" aria-hidden />
          </button>
          <Link href="/" aria-label={`${site.name}, home`} className="relative flex items-center">
            <Image
              src={compact ? site.logo.wide : site.logo.full}
              alt={site.name}
              width={compact ? 180 : 92}
              height={compact ? 36 : 72}
              priority
              className={cn('w-auto transition-all duration-200', compact ? 'h-7 sm:h-8' : 'h-12 sm:h-14')}
            />
          </Link>
        </div>

        <MegaMenu nav={nav} />

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search jewellery"
            aria-expanded={searchOpen}
            className="rounded-full p-2 text-ink hover:bg-tint hover:text-primary"
          >
            <Search className="h-5 w-5" aria-hidden />
          </button>
          <Link href="/wishlist" aria-label="Wishlist" className="rounded-full p-2 text-ink hover:bg-tint hover:text-primary">
            <Heart className="h-5 w-5" aria-hidden />
          </Link>
          <Link href="/stores" aria-label="Store locator" className="hidden rounded-full p-2 text-ink hover:bg-tint hover:text-primary sm:inline-flex">
            <MapPin className="h-5 w-5" aria-hidden />
          </Link>
          <div className="ml-1 hidden md:block">
            <ButtonLink href="/book-appointment" size="sm">
              <CalendarCheck className="h-4 w-4" aria-hidden /> Book Appointment
            </ButtonLink>
          </div>
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-line bg-surface">
          <div className="container-site py-3">
            <SearchBar autoFocus onNavigate={() => setSearchOpen(false)} />
          </div>
        </div>
      )}

      <MobileMenu nav={nav} open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </header>
  );
}
