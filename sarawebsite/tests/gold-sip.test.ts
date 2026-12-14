import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatPaymentMode, isValidMobile10, isValidMpin } from '../src/lib/customer/goldSip.ts';

describe('Gold SIP customer auth & passbook helpers', () => {
  it('validates 10-digit Indian mobile numbers', () => {
    assert.equal(isValidMobile10('9510511540'), true);
    assert.equal(isValidMobile10('6000000001'), true);
    assert.equal(isValidMobile10('5123456789'), false);
    assert.equal(isValidMobile10('951051154'), false);
    assert.equal(isValidMobile10('95105115401'), false);
  });

  it('validates 4-digit numeric MPINs', () => {
    assert.equal(isValidMpin('1234'), true);
    assert.equal(isValidMpin('0000'), true);
    assert.equal(isValidMpin('123'), false);
    assert.equal(isValidMpin('12ab'), false);
    assert.equal(isValidMpin('12345'), false);
  });

  it('formats payment modes cleanly for the passbook table', () => {
    assert.equal(formatPaymentMode('RAZORPAY'), 'Online (Razorpay)');
    assert.equal(formatPaymentMode('upi'), 'UPI');
    assert.equal(formatPaymentMode('CASH'), 'Showroom Cash');
    assert.equal(formatPaymentMode('CARD'), 'Card');
    assert.equal(formatPaymentMode('BANK_TRANSFER'), 'Bank Transfer');
    assert.equal(formatPaymentMode(null), '—');
    assert.equal(formatPaymentMode(undefined), '—');
  });
});
