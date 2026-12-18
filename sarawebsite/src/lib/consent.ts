'use client';

import { useSyncExternalStore } from 'react';
import { CONSENT_COOKIE, MAX_AGE_DAYS, OPTIONAL_CATEGORIES, parseConsent, serializeConsent, type Consent, type ConsentChoice, type OptionalCategory } from './consent-cookie';

/** Cookies that optional services leave behind, removed when their category is switched off. */
const SERVICE_COOKIES: Record<OptionalCategory, RegExp> = {
  performance: /^(_ga|_ga_.+|_gid|_gat.*)$/,
  targeting: /^(_fbp|_fbc|_gcl_.+)$/,
  functional: /^$/,
};

function removeCookies(pattern: RegExp) {
  const host = window.location.hostname.split('.');
  const domains = ['', ...host.slice(0, -1).map((_, i) => `; domain=.${host.slice(i).join('.')}`)];
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0];
    if (pattern.test(name)) domains.forEach((d) => (document.cookie = `${name}=; path=/; max-age=0${d}`));
  }
}

const listeners = new Set<() => void>();
let cached: { text: string; consent: Consent | null } | null = null;

function read(): Consent | null {
  const text = document.cookie;
  if (!cached || cached.text !== text) cached = { text, consent: parseConsent(text) };
  return cached.consent;
}

export function saveConsent(choice: ConsentChoice) {
  const before = read();
  const secure = window.location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${serializeConsent(choice)}; path=/; max-age=${MAX_AGE_DAYS * 86_400}; samesite=lax${secure}`;
  for (const category of OPTIONAL_CATEGORIES) if (!choice[category]) removeCookies(SERVICE_COOKIES[category]);
  cached = null;
  listeners.forEach((l) => l());
  // A script that is already running cannot be unloaded, only a new page can be without it
  if (before && OPTIONAL_CATEGORIES.some((c) => before[c] && !choice[c])) window.location.reload();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** undefined while the page is being prepared, null when the visitor has not chosen yet. */
export function useConsent(): Consent | null | undefined {
  return useSyncExternalStore<Consent | null | undefined>(subscribe, read, () => undefined);
}

const OPEN_EVENT = 'sara:cookie-settings';
export const openCookieSettings = () => window.dispatchEvent(new Event(OPEN_EVENT));
export function onOpenCookieSettings(open: () => void) {
  window.addEventListener(OPEN_EVENT, open);
  return () => window.removeEventListener(OPEN_EVENT, open);
}
