'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Coins, Heart, Menu, Search } from 'lucide-react';
import { site } from '@/config/site';
import { useOnDemand } from '@/hooks/useOnDemand';
import { cn } from '@/lib/utils/cn';
import { MegaMenu } from './MegaMenu';
import { SearchBar } from './SearchBar';
import type { NavData } from './nav';

const loadMenu = () => import('./MobileMenu').then((m) => m.MobileMenu);

export function Header({ nav }: { nav: NavData }) {
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [MobileMenu, fetchMenu] = useOnDemand(loadMenu);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Fetched soon after the page on phones and tablets, so that the first tap on the button need not wait
  useEffect(() => {
    if (!matchMedia('(max-width: 1023px)').matches) return;
    const timer = setTimeout(fetchMenu, 2000);
    return () => clearTimeout(timer);
  }, [fetchMenu]);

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
            aria-expanded={mobileOpen && MobileMenu !== null}
            onClick={() => {
              setMobileOpen(true);
              void fetchMenu();
            }}
          >
            <Menu className="h-6 w-6" aria-hidden />
          </button>
          <Link href="/" aria-label={`${site.name}, home`} className="relative flex items-center">
            <Image
              src={site.logo.full}
              alt={site.name}
              width={92}
              height={68}
              priority
              className={cn('w-auto transition-all duration-200', compact ? 'h-9 sm:h-10' : 'h-12 sm:h-14')}
            />
          </Link>
        </div>

        <MegaMenu nav={nav} />

        <div className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/schemes/suvarna-samruddhi#enroll"
            className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-tint px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary hover:text-on-primary sm:px-3.5 sm:text-sm"
          >
            <Coins className="h-4 w-4 shrink-0" aria-hidden />
            <span>My Gold SIP</span>
          </Link>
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
        </div>
      </div>

      {searchOpen && (
        <div className="border-t border-line bg-surface">
          <div className="container-site py-3">
            <SearchBar autoFocus onNavigate={() => setSearchOpen(false)} />
          </div>
        </div>
      )}

      {mobileOpen && MobileMenu && <MobileMenu nav={nav} onClose={() => setMobileOpen(false)} />}
    </header>
  );
}
