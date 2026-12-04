export type MaritalStatusOption = 'MARRIED' | 'UNMARRIED';

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function isValidPanNumber(value: string): boolean {
  const cleaned = value.trim().toUpperCase();
  return PAN_REGEX.test(cleaned);
}

export function isValidGstNumber(value: string): boolean {
  const cleaned = value.trim().toUpperCase();
  return GSTIN_REGEX.test(cleaned);
}

export function isValidEmailAddress(value: string): boolean {
  return EMAIL_REGEX.test(value.trim());
}

export function getDaysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function formatIsoDateParts(year: number, month1To12: number, day: number): string {
  const mm = String(month1To12).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

/**
 * Formats an ISO YYYY-MM-DD string (or existing display date) as DD Mon YYYY without timezone drift.
 */
export function formatDisplayDate(value?: string | null): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return raw;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const monthLabel = MONTH_SHORT[monthIdx];
  if (!monthLabel || Number.isNaN(day)) return raw;
  return `${String(day).padStart(2, '0')} ${monthLabel} ${year}`;
}

export interface CustomerRegistrationFormValues {
  fullName: string;
  address: string;
  email: string;
  dateOfBirth: string;
  maritalStatus: MaritalStatusOption | '';
  anniversaryDate: string;
  panNumber: string;
  hasGst: boolean;
  gstNumber: string;
}

export function validateCustomerForm(
  values: CustomerRegistrationFormValues,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const name = values.fullName.trim();
  if (!name) {
    errors.fullName = 'Customer name is mandatory.';
  } else if (name.length < 2) {
    errors.fullName = 'Please enter at least 2 characters for customer name.';
  }

  const email = values.email.trim();
  if (email && !isValidEmailAddress(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  const pan = values.panNumber.trim().toUpperCase();
  if (pan && !isValidPanNumber(pan)) {
    errors.panNumber = 'PAN must be 10 characters (e.g. ABCDE1234F).';
  }

  if (values.hasGst) {
    const gst = values.gstNumber.trim().toUpperCase();
    if (!gst) {
      errors.gstNumber = 'Please enter your 15-character GST number to avail GST benefit.';
    } else if (!isValidGstNumber(gst)) {
      errors.gstNumber = 'GST number must be a valid 15-character GSTIN (e.g. 24ABCDE1234F1Z5).';
    }
  }

  return errors;
}
