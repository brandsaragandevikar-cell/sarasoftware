'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Phone, X } from 'lucide-react';
import type { Announcement } from '@/config/site';
import { useSiteSettings } from '@/components/common/SiteSettings';
import { SocialIcons } from '@/components/common/SocialIcons';

const DISMISS_KEY = 'sara-topbar-dismissed';

export function TopBar({ messages, goldRate22k }: { messages: Announcement[]; goldRate22k?: number }) {
  const { contact, social } = useSiteSettings();
  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') setHidden(true);
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    if (messages.length < 2 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const delay = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--topbar-rotate-delay')) || 5000;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % messages.length), delay);
    return () => window.clearInterval(id);
  }, [messages.length, paused]);

  if (hidden || messages.length === 0) return null;
  const current = messages[index % messages.length];

  return (
    <div
      className="bg-primary text-on-primary"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="container-site flex min-h-9 items-center justify-between gap-4 py-1.5 text-xs sm:text-sm">
        <div className="hidden items-center gap-3 lg:flex">
          <a href={`tel:${contact.phoneTel}`} className="flex items-center gap-1.5 hover:text-gold-light">
            <Phone className="h-3.5 w-3.5" aria-hidden /> {contact.phoneDisplay}
          </a>
        </div>
        <p key={index} className="fade-swap flex-1 text-center" aria-live="polite">
          {current.href ? (
            <Link href={current.href} className="underline-offset-4 hover:underline">
              {current.message}
            </Link>
          ) : (
            current.message
          )}
        </p>
        <div className="flex items-center gap-3">
          {goldRate22k ? (
            <Link href="/gold-rate-today" className="hidden whitespace-nowrap hover:text-gold-light md:inline">
              Gold 22K: ₹{goldRate22k.toLocaleString('en-IN')}/g
            </Link>
          ) : null}
          <SocialIcons social={social} className="hidden text-on-primary lg:flex" />
          <button
            type="button"
            onClick={() => {
              setHidden(true);
              try {
                sessionStorage.setItem(DISMISS_KEY, '1');
              } catch {
                /* ignore */
              }
            }}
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
