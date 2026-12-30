'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useOnDemand } from '@/hooks/useOnDemand';
import { onOpenCookieSettings, saveConsent, useConsent } from '@/lib/consent';
import { ACCEPT_ALL, COOKIE_INFO, NECESSARY_ONLY } from '@/lib/consent-cookie';

const loadSettings = () => import('./CookieSettings').then((m) => m.CookieSettings);

/** First-visit cookie notice and the settings window behind "Customize Preferences" and the footer link. */
export function CookieConsent() {
  const consent = useConsent();
  const [open, setOpen] = useState(false);
  const [CookieSettings, fetchSettings] = useOnDemand(loadSettings);
  const openSettings = useCallback(() => {
    setOpen(true);
    void fetchSettings();
  }, [fetchSettings]);
  useEffect(() => onOpenCookieSettings(openSettings), [openSettings]);

  return (
    <>
      {consent === null && <CookieNotice onCustomize={openSettings} />}
      {open && CookieSettings && <CookieSettings initial={consent ?? NECESSARY_ONLY} onClose={() => setOpen(false)} />}
    </>
  );
}

function CookieNotice({ onCustomize }: { onCustomize: () => void }) {
  return (
    <section
      aria-label="Cookie notice"
      data-cookie-notice
      className="fixed inset-x-3 bottom-3 z-50 max-h-[70dvh] overflow-y-auto rounded-lg border border-line bg-surface p-5 shadow-hover sm:inset-x-auto sm:bottom-6 sm:right-24 sm:w-[27rem]"
    >
      <p className="text-sm text-ink-soft">
        We use cookies to run this website. With your permission, we also use them to measure visits and to show maps. Read more in our{' '}
        <Link href={COOKIE_INFO} className="font-medium text-primary underline">
          Privacy Policy
        </Link>
        .
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <Button size="sm" onClick={() => saveConsent(ACCEPT_ALL)}>
          Accept All
        </Button>
        <Button size="sm" variant="outline" onClick={() => saveConsent(NECESSARY_ONLY)} className="whitespace-nowrap !px-3">
          Reject Non-Essential
        </Button>
        <Button size="sm" variant="ghost" onClick={onCustomize} className="sm:col-span-2">
          Customize Preferences
        </Button>
      </div>
    </section>
  );
}
