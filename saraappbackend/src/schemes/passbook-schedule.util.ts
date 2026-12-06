/**
 * Passbook schedule for monthly gold schemes.
 * Installment 1 falls in the month of the first payment (or the first due month if nothing is paid yet);
 * installment n is due in the (n-1)th month after that, between dueDayStart and dueDayEnd, with grace until graceDayEnd.
 * The maturity benefit is credited on the 1st of the month after the last installment month.
 * All calendar maths is done in India Standard Time (UTC+05:30), whatever the server's time zone.
 */

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/** Year and month of a moment, as seen in India. */
function istYearMonth(d: Date): { y: number; m: number } {
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() };
}

/** The moment that is the given wall-clock time in India (month may overflow, like the Date constructor). */
export function istDate(y: number, m: number, day: number, h = 0, min = 0, s = 0, ms = 0): Date {
  return new Date(Date.UTC(y, m, day, h, min, s, ms) - IST_OFFSET_MS);
}

import {
  benefitCreditDate as paymentDateBenefit,
  installmentMonthStart,
  installmentWindow,
} from './payment-date-schedule.util';

export type InstallmentDisplayStatus = 'PAID' | 'DUE' | 'GRACE' | 'OVERDUE' | 'UPCOMING' | 'CANCELLED';
export type BenefitStatus = 'CREDITED' | 'EXPECTED' | 'FORFEITED';

export interface ScheduleInput {
  /** MONTH_WINDOW (1st-10th, default) or PAYMENT_DATE (first payment's day each month, 5-day window) */
  scheduleRule?: 'MONTH_WINDOW' | 'PAYMENT_DATE';
  /** Maturity date if already fixed (PAYMENT_DATE benefit is never before maturity) */
  maturityDate?: Date | null;
  totalInstallments: number;
  dueDayStart: number;
  dueDayEnd: number;
  graceDayEnd: number;
  /** Payment date of installment 1, if paid */
  firstPaidAt: Date | null;
  /** Scheme's next due date (used when nothing is paid yet) */
  nextDueDate: Date | null;
  startDate: Date | null;
  paidInstallments: Set<number>;
  isCancelled: boolean;
  now: Date;
}

export interface InstallmentScheduleEntry {
  installmentNumber: number;
  windowStartDate: Date;
  dueDate: Date;
  graceEndDate: Date;
  displayStatus: InstallmentDisplayStatus;
}

export function buildInstallmentSchedule(input: ScheduleInput): {
  anchorMonth: Date;
  entries: InstallmentScheduleEntry[];
  benefitCreditDate: Date;
} {
  if (input.scheduleRule === 'PAYMENT_DATE') return buildPaymentDateSchedule(input);
  const anchorSource = input.firstPaidAt ?? input.nextDueDate ?? input.startDate ?? input.now;
  const { y, m } = istYearMonth(anchorSource);

  const entries: InstallmentScheduleEntry[] = [];
  for (let n = 1; n <= input.totalInstallments; n++) {
    const monthOffset = m + n - 1;
    const windowStartDate = istDate(y, monthOffset, input.dueDayStart, 0, 0, 0, 0);
    const dueDate = istDate(y, monthOffset, input.dueDayEnd, 23, 59, 59, 999);
    const graceEndDate = istDate(y, monthOffset, input.graceDayEnd, 23, 59, 59, 999);

    let displayStatus: InstallmentDisplayStatus;
    if (input.paidInstallments.has(n)) displayStatus = 'PAID';
    else if (input.isCancelled) displayStatus = 'CANCELLED';
    else if (input.now < windowStartDate) displayStatus = 'UPCOMING';
    else if (input.now <= dueDate) displayStatus = 'DUE';
    else if (input.now <= graceEndDate) displayStatus = 'GRACE';
    else displayStatus = 'OVERDUE';

    entries.push({ installmentNumber: n, windowStartDate, dueDate, graceEndDate, displayStatus });
  }

  return {
    anchorMonth: istDate(y, m, 1),
    entries,
    benefitCreditDate: istDate(y, m + input.totalInstallments, 1),
  };
}

/**
 * PAYMENT_DATE rule: installment n is due on the first payment's day in month n, on time for 5 days,
 * payable (and shown as DUE) from the 1st of that month, and can be paid late afterwards (shown as OVERDUE).
 * Before the first payment, today is used as a preview.
 */
function buildPaymentDateSchedule(input: ScheduleInput) {
  const anchor = input.firstPaidAt ?? input.now;
  const entries: InstallmentScheduleEntry[] = [];
  for (let n = 1; n <= input.totalInstallments; n++) {
    const { windowStart, windowEnd } = installmentWindow(anchor, n);
    let displayStatus: InstallmentDisplayStatus;
    if (input.paidInstallments.has(n)) displayStatus = 'PAID';
    else if (input.isCancelled) displayStatus = 'CANCELLED';
    else if (n > 1 && input.now < installmentMonthStart(anchor, n)) displayStatus = 'UPCOMING';
    else if (input.now <= windowEnd || n === 1) displayStatus = 'DUE';
    else displayStatus = 'OVERDUE';
    // dueDate/graceEndDate = last on-time day, so the window reads "12-17 Feb"
    entries.push({
      installmentNumber: n,
      windowStartDate: windowStart,
      dueDate: windowEnd,
      graceEndDate: windowEnd,
      displayStatus,
    });
  }
  return {
    anchorMonth: entries[0].windowStartDate,
    entries,
    benefitCreditDate: paymentDateBenefit(anchor, input.totalInstallments, input.maturityDate ?? null),
  };
}
