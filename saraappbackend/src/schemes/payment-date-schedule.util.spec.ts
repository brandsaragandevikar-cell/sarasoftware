import { describe, expect, it } from 'vitest';
import {
  actualMaturityDate,
  benefitCreditDate,
  canPayInstallment,
  installmentWindow,
  plannedMaturityDate,
} from './payment-date-schedule.util';
import { buildInstallmentSchedule } from './passbook-schedule.util';

const ist = (iso: string) => new Date(`${iso}+05:30`);
const anchor = ist('2027-01-12T11:30:00'); // first payment 12 Jan 2027

describe('PAYMENT_DATE schedule', () => {
  it('dues on the same date each month with a 5-day window', () => {
    expect(installmentWindow(anchor, 2)).toEqual({
      installmentNumber: 2,
      windowStart: ist('2027-02-12T00:00:00'),
      windowEnd: ist('2027-02-17T23:59:59.999'),
    });
    expect(installmentWindow(anchor, 10).windowStart).toEqual(ist('2027-10-12T00:00:00'));
  });

  it('uses the last day of shorter months', () => {
    const jan31 = ist('2027-01-31T10:00:00');
    expect(installmentWindow(jan31, 2).windowStart).toEqual(ist('2027-02-28T00:00:00'));
    expect(installmentWindow(jan31, 2).windowEnd).toEqual(ist('2027-03-05T23:59:59.999'));
    expect(installmentWindow(jan31, 3).windowStart).toEqual(ist('2027-03-31T00:00:00'));
  });

  it('matures the day after the last window, benefit on the 11th-month date', () => {
    expect(plannedMaturityDate(anchor, 10)).toEqual(ist('2027-10-18T00:00:00'));
    expect(benefitCreditDate(anchor, 10)).toEqual(ist('2027-11-12T00:00:00'));
  });

  it('a late 10th payment matures on the payment day and never credits benefit before maturity', () => {
    const late = actualMaturityDate(anchor, 10, ist('2027-11-20T15:00:00'));
    expect(late).toEqual(ist('2027-11-20T00:00:00'));
    expect(benefitCreditDate(anchor, 10, late)).toEqual(late);
    expect(actualMaturityDate(anchor, 10, ist('2027-10-14T10:00:00'))).toEqual(ist('2027-10-18T00:00:00'));
  });

  it('allows paying from the 1st of the installment month (not before), and late', () => {
    expect(canPayInstallment(anchor, 2, ist('2027-01-20T10:00:00'))).toEqual({
      allowed: false,
      opensAt: ist('2027-02-01T00:00:00'),
    });
    expect(canPayInstallment(anchor, 2, ist('2027-02-01T00:00:00')).allowed).toBe(true);
    expect(canPayInstallment(anchor, 2, ist('2027-02-05T10:00:00')).allowed).toBe(true);
    expect(canPayInstallment(anchor, 2, ist('2027-03-05T10:00:00')).allowed).toBe(true);
    expect(canPayInstallment(null, 1, ist('2027-01-12T10:00:00')).allowed).toBe(true);
  });

  it('passbook shows Due / Overdue / Upcoming under the new rule', () => {
    const { entries, benefitCreditDate: b } = buildInstallmentSchedule({
      scheduleRule: 'PAYMENT_DATE',
      totalInstallments: 10,
      dueDayStart: 1,
      dueDayEnd: 10,
      graceDayEnd: 15,
      firstPaidAt: anchor,
      nextDueDate: null,
      startDate: anchor,
      paidInstallments: new Set([1]),
      isCancelled: false,
      now: ist('2027-03-14T10:00:00'),
    });
    expect(entries.slice(0, 4).map((e) => e.displayStatus)).toEqual(['PAID', 'OVERDUE', 'DUE', 'UPCOMING']);
    // From the 1st of April, installment 4 (due 12 Apr) shows as Due
    const april = buildInstallmentSchedule({
      scheduleRule: 'PAYMENT_DATE',
      totalInstallments: 10,
      dueDayStart: 1,
      dueDayEnd: 10,
      graceDayEnd: 15,
      firstPaidAt: anchor,
      nextDueDate: null,
      startDate: anchor,
      paidInstallments: new Set([1, 2, 3]),
      isCancelled: false,
      now: ist('2027-04-01T09:00:00'),
    });
    expect(april.entries[3].displayStatus).toBe('DUE');
    expect(entries[2].windowStartDate).toEqual(ist('2027-03-12T00:00:00'));
    expect(entries[2].dueDate).toEqual(ist('2027-03-17T23:59:59.999'));
    expect(b).toEqual(ist('2027-11-12T00:00:00'));
  });

  it('one installment per month: after paying in January, the next waits for February', () => {
    const jan15 = ist('2027-01-15T11:00:00'); // 1st installment paid 15 Jan
    // Same month: the 2nd installment cannot be paid
    expect(canPayInstallment(jan15, 2, ist('2027-01-28T10:00:00')).allowed).toBe(false);
    // From 1 Feb it can
    expect(canPayInstallment(jan15, 2, ist('2027-02-01T09:00:00')).allowed).toBe(true);
  });

  it('a missed month can be paid together with the current one, but not the next month', () => {
    const jan15 = ist('2027-01-15T11:00:00');
    const mar5 = ist('2027-03-05T10:00:00'); // February (2nd) was missed
    expect(canPayInstallment(jan15, 2, mar5).allowed).toBe(true); // missed February installment
    expect(canPayInstallment(jan15, 3, mar5).allowed).toBe(true); // current March installment
    expect(canPayInstallment(jan15, 4, mar5).allowed).toBe(false); // April installment must wait
  });
});
