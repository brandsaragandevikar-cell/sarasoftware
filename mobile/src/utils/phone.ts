export const INDIAN_MOBILE_ERROR =
  'Please enter a valid 10-digit Indian mobile number (e.g. 98980 45120).';

/**
 * Extracts exact 10 local digits from supported Indian mobile inputs:
 * - 10 digits: 9898045120
 * - Leading 0 + 10 digits: 09898045120
 * - 91 / +91 + 10 digits: +919898045120, +91 98980 45120, +91-98980-45120
 */
export function extractIndian10Digits(raw: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (!/^[0-9+\s()-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/[^0-9]/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return null;
}

/**
 * Sanitizes free-typed/pasted mobile input into at most 10 local digits for "+91" prefixed inputs.
 */
export function sanitizeLocal10Input(raw: string): string {
  const digits = (raw || '').replace(/[^0-9]/g, '');
  if (digits.length > 10) {
    if (digits.startsWith('91')) return digits.slice(2, 12);
    if (digits.startsWith('0')) return digits.slice(1, 11);
  }
  return digits.slice(0, 10);
}

export function isValidIndianMobile(raw: string): boolean {
  return extractIndian10Digits(raw) !== null;
}

/**
 * Canonical API/storage format: +91XXXXXXXXXX
 */
export function normalizeIndianPhone(raw: string): string {
  const local10 = extractIndian10Digits(raw);
  return local10 ? `+91${local10}` : (raw || '').trim();
}

/**
 * Consistent UI display format: +91 XXXXX XXXXX
 */
export function formatIndianPhone(raw: string | null | undefined): string {
  if (!raw) return '-';
  const local10 = extractIndian10Digits(raw);
  if (local10) {
    return `+91 ${local10.slice(0, 5)} ${local10.slice(5)}`;
  }
  return raw;
}
