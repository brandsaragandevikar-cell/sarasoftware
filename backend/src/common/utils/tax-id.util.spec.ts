import { BadRequestException } from '@nestjs/common';
import { MaritalStatus } from '@prisma/client';
import { describe, it, expect } from 'vitest';
import {
  formatIsoDateOnly,
  isValidGstNumber,
  isValidPanNumber,
  parseIsoDateOnly,
  resolveCustomerProfileDetails,
} from './tax-id.util';

describe('tax-id.util', () => {
  it('validates Indian PAN and GSTIN formats', () => {
    expect(isValidPanNumber('abcde1234f')).toBe(true);
    expect(isValidPanNumber('ABCD1234F')).toBe(false);

    expect(isValidGstNumber('24abcde1234f1z5')).toBe(true);
    expect(isValidGstNumber('24ABCDE1234F1A5')).toBe(false);
  });

  it('parses valid calendar dates and rejects invalid or future dates', () => {
    const parsed = parseIsoDateOnly('1992-08-14', 'Date of birth', { rejectFuture: true });
    expect(formatIsoDateOnly(parsed)).toBe('1992-08-14');

    expect(() => parseIsoDateOnly('1992-02-30', 'Date of birth')).toThrow(BadRequestException);
    expect(() =>
      parseIsoDateOnly('2099-01-01', 'Date of birth', { rejectFuture: true }),
    ).toThrow(BadRequestException);
  });

  it('clears anniversary date when unmarried and clears GSTIN when has_gst is false', () => {
    const unmarried = resolveCustomerProfileDetails({
      marital_status: MaritalStatus.UNMARRIED,
      anniversary_date: '2020-11-28',
      has_gst: false,
      gst_number: '24ABCDE1234F1Z5',
    });
    expect(unmarried.marital_status).toBe(MaritalStatus.UNMARRIED);
    expect(unmarried.anniversary_date).toBeNull();
    expect(unmarried.has_gst).toBe(false);
    expect(unmarried.gst_number).toBeNull();
  });

  it('requires valid GSTIN when has_gst is true and normalizes PAN/GSTIN to uppercase', () => {
    expect(() =>
      resolveCustomerProfileDetails({
        has_gst: true,
        gst_number: '',
      }),
    ).toThrow(BadRequestException);

    const married = resolveCustomerProfileDetails({
      marital_status: MaritalStatus.MARRIED,
      anniversary_date: '2020-11-28',
      pan_number: 'abcde1234f',
      has_gst: true,
      gst_number: '24abcde1234f1z5',
    });
    expect(married.pan_number).toBe('ABCDE1234F');
    expect(married.gst_number).toBe('24ABCDE1234F1Z5');
    expect(married.has_gst).toBe(true);
    expect(formatIsoDateOnly(married.anniversary_date)).toBe('2020-11-28');
  });
});
