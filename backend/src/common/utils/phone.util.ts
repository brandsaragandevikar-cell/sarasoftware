import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export const INVALID_MOBILE_MESSAGE =
  'Please provide a valid 10-digit Indian mobile number (e.g. 9898045120 or +919898045120)';

/**
 * Extracts the 10 local digits from supported Indian mobile representations:
 * - 10 digits: 9898045120
 * - Leading 0 + 10 digits: 09898045120
 * - Country code 91 / +91 + 10 digits: +919898045120, +91 98980 45120, 91-98980-45120
 * Returns null if the input does not resolve to an exact 10-digit Indian number.
 */
export function extractIndian10Digits(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (!/^[0-9+\s()-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits.length === 10) {
    return digits;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return null;
}

/**
 * Returns true if input is a valid 10-digit Indian mobile number (with optional 0 / 91 / +91 prefix).
 */
export function isValidIndianMobile(raw: string): boolean {
  return extractIndian10Digits(raw) !== null;
}

/**
 * Normalizes valid Indian mobile numbers to canonical E.164 format (+91XXXXXXXXXX).
 * Returns trimmed input if not a valid 10-digit Indian mobile number.
 */
export function normalizePhone(raw: string): string {
  const local10 = extractIndian10Digits(raw);
  if (local10) {
    return `+91${local10}`;
  }
  return (raw || '').trim();
}

/**
 * Generates candidate phone representations for reliable DB matching.
 */
export function getPhoneLookupVariants(raw: string): string[] {
  const clean = (raw || '').trim();
  if (!clean) return [];
  const local10 = extractIndian10Digits(clean);
  const variants = new Set<string>();

  if (local10) {
    variants.add(local10);
    variants.add(`+91${local10}`);
    variants.add(`91${local10}`);
  } else {
    variants.add(clean);
  }

  return Array.from(variants);
}

@ValidatorConstraint({ name: 'isIndianMobile', async: false })
export class IsIndianMobileConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    return isValidIndianMobile(value);
  }

  defaultMessage(): string {
    return INVALID_MOBILE_MESSAGE;
  }
}

/**
 * Class-validator decorator enforcing consistent 10-digit Indian mobile validation across all DTOs.
 */
export function IsIndianMobile(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [],
      validator: IsIndianMobileConstraint,
    });
  };
}
