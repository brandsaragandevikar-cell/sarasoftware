import { describe, expect, it } from 'vitest';
import { isDemoOtpAllowed, parseDemoOtpPhones } from './demo-otp.util';

describe('demo OTP allow-list', () => {
  const prod = (list?: string) => ({ NODE_ENV: 'production', DEMO_OTP_PHONES: list });

  it('accepts listed numbers in any Indian format', () => {
    const env = prod('9510511540, +91 98765 43210');
    expect(isDemoOtpAllowed('9510511540', env)).toBe(true);
    expect(isDemoOtpAllowed('+919510511540', env)).toBe(true);
    expect(isDemoOtpAllowed('09876543210', env)).toBe(true);
  });

  it('rejects other numbers, including a mistyped one', () => {
    const env = prod('9510511540');
    expect(isDemoOtpAllowed('9150511540', env)).toBe(false);
    expect(isDemoOtpAllowed('not-a-number', env)).toBe(false);
  });

  it('fails safe in production when the list is missing, open in development', () => {
    expect(isDemoOtpAllowed('9510511540', prod(undefined))).toBe(false);
    expect(isDemoOtpAllowed('9510511540', prod('  '))).toBe(false);
    expect(isDemoOtpAllowed('9510511540', { NODE_ENV: 'development' })).toBe(true);
  });

  it('parses separators and ignores junk', () => {
    expect([...parseDemoOtpPhones('9510511540;9876543210\n123, abc')]).toEqual(['9510511540', '9876543210']);
  });
});
