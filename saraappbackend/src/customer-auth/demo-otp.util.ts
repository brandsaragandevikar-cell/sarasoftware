import { extractIndian10Digits } from '../common/utils/phone.util';

/**
 * Testing-phase login control (until a real SMS OTP provider is connected).
 *
 * The demo OTP 123456 only works for mobile numbers listed in DEMO_OTP_PHONES (comma-separated,
 * any Indian format, e.g. "9510511540, +919876543210"). Other numbers cannot request an OTP, and no
 * customer record is created for them.
 *
 * If DEMO_OTP_PHONES is not set: allowed for everyone in development (NODE_ENV != production),
 * blocked for everyone in production (fail safe).
 */
export const DEMO_OTP = '123456';
export const DEMO_OTP_BLOCKED_MESSAGE =
  'App login is currently limited to test users. Please contact the SARA showroom for access.';

export function parseDemoOtpPhones(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  for (const part of (raw || '').split(/[,;\n]/)) {
    const digits = extractIndian10Digits(part.trim());
    if (digits) out.add(digits);
  }
  return out;
}

export function isDemoOtpAllowed(phone: string, env: Record<string, string | undefined> = process.env): boolean {
  const digits = extractIndian10Digits(phone);
  if (!digits) return false;
  const raw = env.DEMO_OTP_PHONES;
  if (!raw || !raw.trim()) return env.NODE_ENV !== 'production';
  return parseDemoOtpPhones(raw).has(digits);
}
