import 'server-only';

/**
 * Cloudflare Turnstile server-side verification.
 * Active only when TURNSTILE_SECRET_KEY is set; until then forms rely on the honeypot,
 * the time check, rate limiting and validation.
 */
export function turnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

export async function verifyTurnstile(token: string | undefined, ip: string): Promise<boolean> {
  if (!turnstileEnabled()) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token });
    if (ip && ip !== 'unknown') body.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

/** Submissions faster than this after page load are treated as bots. */
export const MIN_FILL_MS = 3000;
/** Forms left open longer than this are asked to refresh (stale timestamp). */
export const MAX_FORM_AGE_MS = 6 * 60 * 60 * 1000;
