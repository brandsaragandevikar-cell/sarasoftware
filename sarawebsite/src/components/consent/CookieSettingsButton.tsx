'use client';

import { openCookieSettings } from '@/lib/consent';

/** Reopens the cookie choices (footer). */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      Cookie Settings
    </button>
  );
}
