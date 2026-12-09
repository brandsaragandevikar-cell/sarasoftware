'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Announcement } from '@/config/site';
import { useSiteSettings } from '@/components/common/SiteSettings';
import { SocialIcons } from '@/components/common/SocialIcons';

/** Older versions remembered a closed bar for the whole browser session; that key is cleared. */
const OLD_DISMISS_KEY = 'sara-topbar-dismissed';

/**
 * Announcement bar: the messages scroll continuously from right to left (pauses on hover;
 * static for visitors who prefer reduced motion). Messages come from CMS > Website > Top Bar.
 * Closing it hides it on the current page only; it shows again on the next page or refresh.
 */
export function TopBar({ messages }: { messages: Announcement[] }) {
  const { social } = useSiteSettings();
  const [hidden, setHidden] = useState(false);
  const pathname = usePathname();

  // Show the bar again whenever the visitor opens another page.
  useEffect(() => setHidden(false), [pathname]);

  useEffect(() => {
    try {
      sessionStorage.removeItem(OLD_DISMISS_KEY);
    } catch {
      /* storage unavailable */
    }
  }, []);

  if (hidden || messages.length === 0) return null;

  // Speed stays similar whatever the text length: about 0.18 s per character, at least 18 s.
  const chars = messages.reduce((n, m) => n + m.message.length, 0);
  const duration = `${Math.max(18, Math.round(chars * 0.18))}s`;

  const items = (copy: number) =>
    messages.map((m, i) => (
      <span key={`${copy}-${i}`} className="flex items-center gap-[var(--marquee-gap)] whitespace-nowrap">
        {m.href ? (
          <Link href={m.href} tabIndex={copy ? -1 : undefined} className="underline-offset-4 hover:underline">
            {m.message}
          </Link>
        ) : (
          m.message
        )}
        <span aria-hidden className="text-gold-light">
          ✦
        </span>
      </span>
    ));

  return (
    <div className="bg-primary text-on-primary">
      <div className="container-site flex min-h-9 items-center gap-4 py-1.5 text-xs sm:text-sm">
        <div className="marquee flex-1" style={{ ['--marquee-duration' as string]: duration }} aria-label="Announcements">
          <div className="marquee__content">{items(0)}</div>
          <div className="marquee__content" aria-hidden>
            {items(1)}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <SocialIcons social={social} className="hidden text-on-primary lg:flex" />
          <button
            type="button"
            onClick={() => setHidden(true)}
            aria-label="Close announcement"
            className="rounded-full p-1 hover:bg-primary-dark"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
