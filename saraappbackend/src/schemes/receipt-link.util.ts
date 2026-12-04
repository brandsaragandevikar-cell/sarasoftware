import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Short-lived signed links for downloading a scheme payment receipt PDF without a bearer token
 * (so the mobile app can hand the URL to the phone's browser, which saves the PDF).
 */
const DEFAULT_TTL_SECONDS = 10 * 60;

function secret(): string {
  const key = process.env.RECEIPT_LINK_SECRET || process.env.JWT_SECRET;
  if (!key) throw new Error('RECEIPT_LINK_SECRET or JWT_SECRET must be set to sign receipt links');
  return key;
}

function sign(receiptNumber: string, exp: number): string {
  return createHmac('sha256', secret()).update(`scheme-receipt:${receiptNumber}:${exp}`).digest('base64url');
}

export function createReceiptSignature(receiptNumber: string, nowMs = Date.now(), ttlSeconds = DEFAULT_TTL_SECONDS) {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  return { exp, sig: sign(receiptNumber, exp) };
}

export function verifyReceiptSignature(receiptNumber: string, exp: number, sig: string, nowMs = Date.now()): boolean {
  if (!Number.isFinite(exp) || !sig || exp < Math.floor(nowMs / 1000)) return false;
  const expected = Buffer.from(sign(receiptNumber, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
