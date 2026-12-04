import { BadRequestException } from '@nestjs/common';
import { MaritalStatus } from '@prisma/client';

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const INVALID_PAN_MESSAGE =
  'Please enter a valid 10-character PAN card number (e.g. ABCDE1234F)';
export const INVALID_GSTIN_MESSAGE =
  'Please enter a valid 15-character GST number (e.g. 24ABCDE1234F1Z5)';

export interface CustomerProfileDetailInput {
  email?: string | null;
  city?: string | null;
  address?: string | null;
  pincode?: string | null;
  date_of_birth?: string | null;
  marital_status?: MaritalStatus | null;
  anniversary_date?: string | null;
  pan_number?: string | null;
  has_gst?: boolean;
  gst_number?: string | null;
}

export interface ExistingCustomerTaxProfile {
  marital_status?: MaritalStatus | null;
  has_gst?: boolean;
  gst_number?: string | null;
}

export interface CustomerDetailUpdateData {
  email?: string | null;
  city?: string | null;
  address?: string | null;
  pincode?: string | null;
  date_of_birth?: Date | null;
  marital_status?: MaritalStatus | null;
  anniversary_date?: Date | null;
  pan_number?: string | null;
  has_gst?: boolean;
  gst_number?: string | null;
}

export function normalizePanNumber(raw?: string | null): string | null {
  const cleaned = (raw ?? '').trim().toUpperCase();
  return cleaned || null;
}

export function isValidPanNumber(raw: string): boolean {
  const normalized = normalizePanNumber(raw);
  return Boolean(normalized && PAN_REGEX.test(normalized));
}

export function normalizeGstNumber(raw?: string | null): string | null {
  const cleaned = (raw ?? '').trim().toUpperCase();
  return cleaned || null;
}

export function isValidGstNumber(raw: string): boolean {
  const normalized = normalizeGstNumber(raw);
  return Boolean(normalized && GSTIN_REGEX.test(normalized));
}

/**
 * Parses a YYYY-MM-DD date string into UTC midnight Date, rejecting invalid calendar dates.
 */
export function parseIsoDateOnly(
  raw: string | null | undefined,
  fieldLabel: string,
  options?: { rejectFuture?: boolean },
): Date | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;

  if (!ISO_DATE_ONLY_REGEX.test(trimmed)) {
    throw new BadRequestException(`${fieldLabel} must be in YYYY-MM-DD format`);
  }

  const [yearStr, monthStr, dayStr] = trimmed.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new BadRequestException(`${fieldLabel} is not a valid calendar date`);
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new BadRequestException(`${fieldLabel} is not a valid calendar date`);
  }

  if (options?.rejectFuture) {
    const now = new Date();
    const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    if (parsed.getTime() > todayUtc) {
      throw new BadRequestException(`${fieldLabel} cannot be in the future`);
    }
  }

  return parsed;
}

/**
 * Formats a stored Date or ISO string to YYYY-MM-DD for API payloads.
 */
export function formatIsoDateOnly(value?: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

/**
 * Normalizes and validates optional registration/profile fields consistently across endpoints.
 */
export function resolveCustomerProfileDetails(
  input: CustomerProfileDetailInput,
  existing?: ExistingCustomerTaxProfile,
): CustomerDetailUpdateData {
  const data: CustomerDetailUpdateData = {};

  if (input.email !== undefined) {
    const cleanEmail = (input.email ?? '').trim().toLowerCase();
    data.email = cleanEmail || null;
  }
  if (input.city !== undefined) {
    data.city = (input.city ?? '').trim() || null;
  }
  if (input.address !== undefined) {
    data.address = (input.address ?? '').trim() || null;
  }
  if (input.pincode !== undefined) {
    data.pincode = (input.pincode ?? '').trim() || null;
  }

  if (input.date_of_birth !== undefined) {
    data.date_of_birth = parseIsoDateOnly(input.date_of_birth, 'Date of birth', {
      rejectFuture: true,
    });
  }

  if (input.marital_status !== undefined) {
    data.marital_status = input.marital_status;
  }

  const effectiveMaritalStatus =
    input.marital_status !== undefined ? input.marital_status : existing?.marital_status;

  if (effectiveMaritalStatus === MaritalStatus.UNMARRIED) {
    data.anniversary_date = null;
  } else if (input.anniversary_date !== undefined) {
    data.anniversary_date =
      effectiveMaritalStatus === MaritalStatus.MARRIED
        ? parseIsoDateOnly(input.anniversary_date, 'Anniversary date', { rejectFuture: true })
        : null;
  }

  if (input.pan_number !== undefined) {
    const normalizedPan = normalizePanNumber(input.pan_number);
    if (normalizedPan && !PAN_REGEX.test(normalizedPan)) {
      throw new BadRequestException(INVALID_PAN_MESSAGE);
    }
    data.pan_number = normalizedPan;
  }

  if (input.has_gst === false) {
    data.has_gst = false;
    data.gst_number = null;
  } else if (input.has_gst === true) {
    const candidateGst =
      input.gst_number !== undefined
        ? normalizeGstNumber(input.gst_number)
        : normalizeGstNumber(existing?.gst_number);
    if (!candidateGst) {
      throw new BadRequestException('Please enter your 15-character GST number to claim GST benefit');
    }
    if (!GSTIN_REGEX.test(candidateGst)) {
      throw new BadRequestException(INVALID_GSTIN_MESSAGE);
    }
    data.has_gst = true;
    data.gst_number = candidateGst;
  } else if (input.gst_number !== undefined) {
    const normalizedGst = normalizeGstNumber(input.gst_number);
    if (normalizedGst) {
      if (!GSTIN_REGEX.test(normalizedGst)) {
        throw new BadRequestException(INVALID_GSTIN_MESSAGE);
      }
      data.has_gst = true;
      data.gst_number = normalizedGst;
    } else {
      data.has_gst = false;
      data.gst_number = null;
    }
  }

  return data;
}
