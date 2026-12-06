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

type LinkKind = 'scheme-receipt' | 'scheme-statement';

function sign(kind: LinkKind, id: string, exp: number): string {
  return createHmac('sha256', secret()).update(`${kind}:${id}:${exp}`).digest('base64url');
}

function create(kind: LinkKind, id: string, nowMs: number, ttlSeconds: number) {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  return { exp, sig: sign(kind, id, exp) };
}

function verify(kind: LinkKind, id: string, exp: number, sig: string, nowMs: number): boolean {
  if (!Number.isFinite(exp) || !sig || exp < Math.floor(nowMs / 1000)) return false;
  const expected = Buffer.from(sign(kind, id, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function createReceiptSignature(receiptNumber: string, nowMs = Date.now(), ttlSeconds = DEFAULT_TTL_SECONDS) {
  return create('scheme-receipt', receiptNumber, nowMs, ttlSeconds);
}

export function verifyReceiptSignature(receiptNumber: string, exp: number, sig: string, nowMs = Date.now()): boolean {
  return verify('scheme-receipt', receiptNumber, exp, sig, nowMs);
}

/** Signed link for a full scheme statement PDF (keyed by scheme id). */
export function createStatementSignature(schemeId: string, nowMs = Date.now(), ttlSeconds = DEFAULT_TTL_SECONDS) {
  return create('scheme-statement', schemeId, nowMs, ttlSeconds);
}

export function verifyStatementSignature(schemeId: string, exp: number, sig: string, nowMs = Date.now()): boolean {
  return verify('scheme-statement', schemeId, exp, sig, nowMs);
}
