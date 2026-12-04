import { beforeAll, describe, expect, it } from 'vitest';
import { createReceiptSignature, verifyReceiptSignature } from './receipt-link.util';

describe('receipt download links', () => {
  beforeAll(() => {
    process.env.RECEIPT_LINK_SECRET = 'test-secret';
  });

  it('accepts a fresh signature for the same receipt', () => {
    const now = Date.now();
    const { exp, sig } = createReceiptSignature('SSR-0001', now);
    expect(verifyReceiptSignature('SSR-0001', exp, sig, now)).toBe(true);
  });

  it('rejects another receipt number, a tampered signature and an expired link', () => {
    const now = Date.now();
    const { exp, sig } = createReceiptSignature('SSR-0001', now, 60);
    expect(verifyReceiptSignature('SSR-0002', exp, sig, now)).toBe(false);
    expect(verifyReceiptSignature('SSR-0001', exp, sig.slice(0, -1) + 'x', now)).toBe(false);
    expect(verifyReceiptSignature('SSR-0001', exp + 1, sig, now)).toBe(false);
    expect(verifyReceiptSignature('SSR-0001', exp, sig, now + 61_000)).toBe(false);
  });
});
