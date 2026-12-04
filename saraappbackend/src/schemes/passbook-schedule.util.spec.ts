import { describe, expect, it } from 'vitest';
import { buildInstallmentSchedule, istDate } from './passbook-schedule.util';

const base = {
  totalInstallments: 10,
  dueDayStart: 1,
  dueDayEnd: 10,
  graceDayEnd: 15,
  nextDueDate: null,
  startDate: null,
  isCancelled: false,
};
const ist = (iso: string) => new Date(`${iso}+05:30`);

describe('buildInstallmentSchedule', () => {
  it('anchors installment 1 to the first payment month and steps monthly', () => {
    const { entries, benefitCreditDate } = buildInstallmentSchedule({
      ...base,
      firstPaidAt: ist('2026-10-05T11:00:00'),
      paidInstallments: new Set([1, 2]),
      now: ist('2026-12-04T15:00:00'),
    });
    expect(entries).toHaveLength(10);
    expect(entries[0].dueDate).toEqual(istDate(2026, 9, 10, 23, 59, 59, 999)); // 10 Oct 2026
    expect(entries[2].dueDate).toEqual(ist('2026-12-10T23:59:59.999')); // 3rd -> 10 Dec
    expect(entries[9].dueDate).toEqual(ist('2027-07-10T23:59:59.999')); // 10th -> 10 Jul 2027
    expect(benefitCreditDate).toEqual(ist('2027-08-01T00:00:00')); // benefit 1 Aug 2027
    expect(entries.map((e) => e.displayStatus).slice(0, 4)).toEqual(['PAID', 'PAID', 'DUE', 'UPCOMING']);
  });

  it('uses India time: a payment at 2 AM IST on the 1st counts for that month', () => {
    const { entries } = buildInstallmentSchedule({
      ...base,
      firstPaidAt: ist('2026-11-01T02:00:00'), // still 31 Oct in UTC
      paidInstallments: new Set([1]),
      now: ist('2026-11-02T10:00:00'),
    });
    expect(entries[0].dueDate).toEqual(ist('2026-11-10T23:59:59.999'));
  });

  it('marks grace and overdue windows for unpaid installments', () => {
    const opts = { ...base, firstPaidAt: ist('2026-10-02T10:00:00'), paidInstallments: new Set([1, 2]) };
    expect(buildInstallmentSchedule({ ...opts, now: ist('2026-12-12T10:00:00') }).entries[2].displayStatus).toBe('GRACE');
    expect(buildInstallmentSchedule({ ...opts, now: ist('2026-12-16T10:00:00') }).entries[2].displayStatus).toBe('OVERDUE');
  });

  it('uses the next due date when nothing is paid and marks cancelled schemes', () => {
    const { entries } = buildInstallmentSchedule({
      ...base,
      firstPaidAt: null,
      nextDueDate: ist('2027-01-10T23:59:59'),
      paidInstallments: new Set(),
      isCancelled: true,
      now: ist('2026-12-04T10:00:00'),
    });
    expect(entries[0].dueDate).toEqual(ist('2027-01-10T23:59:59.999'));
    expect(entries[0].displayStatus).toBe('CANCELLED');
  });
});
