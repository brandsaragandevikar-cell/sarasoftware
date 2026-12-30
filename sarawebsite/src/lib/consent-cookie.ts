/** Visitor's cookie choice. Kept in a first-party cookie, so the server never needs it and pages stay cacheable. */
export const OPTIONAL_CATEGORIES = ['performance', 'targeting', 'functional'] as const;
export type OptionalCategory = (typeof OPTIONAL_CATEGORIES)[number];
export type ConsentChoice = Record<OptionalCategory, boolean>;
export type Consent = ConsentChoice & {
  /** Version of the cookie policy that was accepted or declined. */
  version: number;
  /** When the choice was made (ISO time). */
  decidedAt: string;
};

/** Raise this when the cookie categories or their use change: every visitor is then asked again. */
export const CONSENT_VERSION = 1;
export const CONSENT_COOKIE = 'sara_consent';
export const MAX_AGE_DAYS = 180;

export const ACCEPT_ALL: ConsentChoice = { performance: true, targeting: true, functional: true };
export const NECESSARY_ONLY: ConsentChoice = { performance: false, targeting: false, functional: false };

/** The stored choice; null when there is none, it is for an older policy or it cannot be read. */
export function parseConsent(cookies: string): Consent | null {
  const raw = cookies
    .split('; ')
    .find((c) => c.startsWith(`${CONSENT_COOKIE}=`))
    ?.slice(CONSENT_COOKIE.length + 1);
  if (!raw) return null;
  try {
    const c = JSON.parse(decodeURIComponent(raw)) as Partial<Consent>;
    if (c.version !== CONSENT_VERSION || typeof c.decidedAt !== 'string') return null;
    return {
      version: c.version,
      decidedAt: c.decidedAt,
      performance: c.performance === true,
      targeting: c.targeting === true,
      functional: c.functional === true,
    };
  } catch {
    return null;
  }
}

export function serializeConsent(choice: ConsentChoice, now = new Date()): string {
  const consent: Consent = { ...choice, version: CONSENT_VERSION, decidedAt: now.toISOString() };
  return encodeURIComponent(JSON.stringify(consent));
}

/** Where the privacy policy explains the cookies. */
export const COOKIE_INFO = '/privacy-policy#cookies-4';
