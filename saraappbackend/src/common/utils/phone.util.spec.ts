import { describe, it, expect } from 'vitest';
import {
  extractIndian10Digits,
  getPhoneLookupVariants,
  isValidIndianMobile,
  normalizePhone,
} from './phone.util';

describe('phone.util', () => {
  it('normalizes 10-digit, leading-0, 91, and spaced +91 numbers consistently to +91XXXXXXXXXX', () => {
    expect(normalizePhone('9898045120')).toBe('+919898045120');
    expect(normalizePhone('09898045120')).toBe('+919898045120');
    expect(normalizePhone('919898045120')).toBe('+919898045120');
    expect(normalizePhone('+91 98980 45120')).toBe('+919898045120');
    expect(normalizePhone('+91-98980-45120')).toBe('+919898045120');
  });

  it('rejects partial +91 inputs with fewer than 10 local digits and malformed numbers', () => {
    expect(extractIndian10Digits('+91 989801234')).toBeNull();
    expect(extractIndian10Digits('989801234')).toBeNull();
    expect(extractIndian10Digits('98980123456')).toBeNull();
    expect(isValidIndianMobile('+91 989801234')).toBe(false);
    expect(isValidIndianMobile('+91 98980 45120')).toBe(true);
  });

  it('generates consistent lookup variants across formats', () => {
    expect(getPhoneLookupVariants('+91 98980 45120')).toEqual([
      '9898045120',
      '+919898045120',
      '919898045120',
    ]);
  });
});
