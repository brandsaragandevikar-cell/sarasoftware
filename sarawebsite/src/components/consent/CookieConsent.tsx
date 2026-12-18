'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { cn } from '@/lib/utils/cn';
import { onOpenCookieSettings, saveConsent, useConsent } from '@/lib/consent';
import { ACCEPT_ALL, NECESSARY_ONLY, type ConsentChoice, type OptionalCategory } from '@/lib/consent-cookie';

type Tab = { id: 'privacy' | 'necessary' | OptionalCategory; name: string; text: string };

/** Keep in step with the Cookie Policy (config/policies.ts). */
const TABS: Tab[] = [
  {
    id: 'privacy',
    name: 'Your Privacy',
    text: 'Cookies are small files that a website keeps in your browser. We use a few to run this website, and a few more only if you agree. Choose a category to read what it does and to switch it on or off. You can change your choice at any time with “Cookie Settings” at the bottom of every page.',
  },
  {
    id: 'necessary',
    name: 'Necessary Cookies',
    text: 'Needed for the website to work, so they are always on. They remember this cookie choice, keep you logged in to your Gold SIP account, protect our forms and hold the wishlist you save on this device.',
  },
  {
    id: 'performance',
    name: 'Performance Cookies',
    text: 'Help us see how many people visit and which pages they find useful, through Google Analytics. If this is off, we do not measure your visit.',
  },
  {
    id: 'targeting',
    name: 'Targeting Cookies',
    text: 'Would let us and our advertising partners show you jewellery that matches your interests on other websites. We do not use any at present. If we start, we will use them only if this is on.',
  },
  {
    id: 'functional',
    name: 'Functional Cookies',
    text: 'Switch on extras from other companies, such as the Google Maps of our showrooms. If this is off, you can still open each map yourself.',
  },
];
const isOptional = (id: Tab['id']): id is OptionalCategory => id !== 'privacy' && id !== 'necessary';

/** First-visit cookie notice and the settings window behind "Customize Preferences" and the footer link. */
export function CookieConsent() {
  const consent = useConsent();
  const [open, setOpen] = useState(false);
  useEffect(() => onOpenCookieSettings(() => setOpen(true)), []);

  return (
    <>
      {consent === null && <CookieNotice onCustomize={() => setOpen(true)} />}
      {open && <CookieSettings initial={consent ?? NECESSARY_ONLY} onClose={() => setOpen(false)} />}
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
        <Link href="/cookies" className="font-medium text-primary underline">
          Cookie Policy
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

function CookieSettings({ initial, onClose }: { initial: ConsentChoice; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [active, setActive] = useState<Tab['id']>('privacy');
  const [choice, setChoice] = useState<ConsentChoice>({
    performance: initial.performance,
    targeting: initial.targeting,
    functional: initial.functional,
  });

  // A native modal dialog: keeps keyboard focus inside, closes with Escape and returns focus afterwards
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
      element?.close();
    };
  }, []);

  const save = (c: ConsentChoice) => {
    onClose();
    saveConsent(c);
  };
  const isOn = (tab: Tab['id']) => (isOptional(tab) ? choice[tab] : true);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === active) + step + TABS.length) % TABS.length];
    setActive(next.id);
    document.getElementById(`${id}-tab-${next.id}`)?.focus();
  };
  const tab = TABS.find((t) => t.id === active)!;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault(); // Escape: React removes the dialog, which also closes it
        onClose();
      }}
      onClick={(e) => e.target === dialog.current && onClose()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-lg bg-surface p-0 text-ink shadow-hover backdrop:bg-[var(--bg-overlay)]"
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id={`${id}-title`} className="text-xl">
            Cookie Settings
          </h2>
          <button type="button" onClick={onClose} aria-label="Close cookie settings" className="rounded-full p-2 text-ink-soft hover:bg-tint hover:text-primary">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="grid gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-[14rem_1fr]">
          <div role="tablist" aria-label="Cookie categories" aria-orientation="vertical" onKeyDown={onKeyDown} className="flex flex-col gap-px">
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`${id}-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={t.id === active}
                aria-controls={`${id}-panel`}
                tabIndex={t.id === active ? 0 : -1}
                onClick={() => setActive(t.id)}
                className={cn(
                  'flex min-h-11 items-center justify-between gap-2 border-l-4 px-4 py-2 text-left text-sm',
                  t.id === active ? 'border-primary bg-surface font-medium text-primary' : 'border-transparent bg-muted hover:bg-tint',
                )}
              >
                {t.name}
                {t.id !== 'privacy' &&
                  (isOn(t.id) ? (
                    <>
                      <Check className="h-4 w-4 shrink-0 text-success" aria-hidden />
                      <span className="sr-only">On</span>
                    </>
                  ) : (
                    <>
                      <X className="h-4 w-4 shrink-0 text-error" aria-hidden />
                      <span className="sr-only">Off</span>
                    </>
                  ))}
              </button>
            ))}
          </div>

          <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${active}`} className="min-h-52 bg-surface p-5">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg">{tab.name}</h3>
              {tab.id === 'necessary' && <span className="shrink-0 text-sm font-medium text-success">Always on</span>}
              {isOptional(tab.id) && (
                <Switch label={tab.name} on={choice[tab.id]} onChange={(on) => setChoice((c) => ({ ...c, [tab.id]: on }))} />
              )}
            </div>
            <p className="mt-3 text-sm text-ink-soft">{tab.text}</p>
            <Link href="/cookies" onClick={onClose} className="mt-3 inline-block text-sm font-medium text-primary underline">
              Cookie Policy
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <Button size="sm" variant="ghost" onClick={() => save(NECESSARY_ONLY)}>
            Reject Non-Essential
          </Button>
          <Button size="sm" variant="outline" onClick={() => save(choice)}>
            Save
          </Button>
          <Button size="sm" onClick={() => save(ACCEPT_ALL)}>
            Accept All
          </Button>
        </div>
      </div>
    </dialog>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="flex shrink-0 items-center gap-2 text-sm text-ink-soft"
    >
      <span aria-hidden>{on ? 'On' : 'Off'}</span>
      <span aria-hidden className={cn('relative h-7 w-12 rounded-full transition-colors', on ? 'bg-primary' : 'bg-ink-muted')}>
        <span className={cn('absolute left-1 top-1 h-5 w-5 rounded-full bg-surface transition-transform', on && 'translate-x-5')} />
      </span>
    </button>
  );
}
