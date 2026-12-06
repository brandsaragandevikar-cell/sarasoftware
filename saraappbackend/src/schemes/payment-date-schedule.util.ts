/**
 * PAYMENT_DATE schedule rule (schemes opened from Dec 2026):
 * - The first payment's date is the scheme's monthly date (e.g. paid 12 Jan -> due on the 12th).
 *   In shorter months the last day is used (31 Jan -> 28/29 Feb).
 * - Installment n is due on that date and stays "on time" for 5 more days (12th-17th).
 *   It can be paid from the 1st of its month (not earlier); after the window it can still be paid late
 *   (no cancellation, no fee). The app reminds the customer from the 1st of that month until it is paid.
 * - Maturity: the day after the 10th installment's window (12 Oct -> 18 Oct), or the day the 10th is paid if later.
 * - 80% benefit: on the scheme date in the 11th month (12 Nov), or at maturity if that is later.
 * All dates are calendar days in India time (UTC+05:30).
 */

export const PAYMENT_WINDOW_EXTRA_DAYS = 5;
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

function istParts(d: Date) {
  const s = new Date(d.getTime() + IST_OFFSET_MS);
  return { y: s.getUTCFullYear(), m: s.getUTCMonth(), day: s.getUTCDate() };
}

/** Moment for a wall-clock time in India (month may overflow). */
function ist(y: number, m: number, day: number, h = 0, min = 0, sec = 0, ms = 0): Date {
  return new Date(Date.UTC(y, m, day, h, min, sec, ms) - IST_OFFSET_MS);
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
}

/** Start of the due day for installment n (n = 1 is the anchor month). */
export function dueDayStart(anchor: Date, n: number): Date {
  const { y, m, day } = istParts(anchor);
  const target = new Date(Date.UTC(y, m + n - 1, 1));
  const ty = target.getUTCFullYear();
  const tm = target.getUTCMonth();
  return ist(ty, tm, Math.min(day, daysInMonth(ty, tm)));
}

export interface PaymentDateWindow {
  installmentNumber: number;
  /** Opens (00:00 IST on the due day) */
  windowStart: Date;
  /** Last on-time moment (23:59:59.999 IST, due day + 5) */
  windowEnd: Date;
}

export function installmentWindow(anchor: Date, n: number): PaymentDateWindow {
  const start = dueDayStart(anchor, n);
  const { y, m, day } = istParts(start);
  return {
    installmentNumber: n,
    windowStart: start,
    windowEnd: ist(y, m, day + PAYMENT_WINDOW_EXTRA_DAYS, 23, 59, 59, 999),
  };
}

/** Planned maturity: 00:00 IST the day after the last installment's window. */
export function plannedMaturityDate(anchor: Date, totalInstallments: number): Date {
  return new Date(installmentWindow(anchor, totalInstallments).windowEnd.getTime() + 1);
}

/** Actual maturity once the last installment is paid: planned date, or the payment day if paid later. */
export function actualMaturityDate(anchor: Date, totalInstallments: number, lastPaidAt: Date): Date {
  const planned = plannedMaturityDate(anchor, totalInstallments);
  if (lastPaidAt <= planned) return planned;
  const { y, m, day } = istParts(lastPaidAt);
  return ist(y, m, day);
}

/** Benefit credit date: scheme date in month (total + 1), not before maturity. */
export function benefitCreditDate(anchor: Date, totalInstallments: number, maturity?: Date | null): Date {
  const planned = dueDayStart(anchor, totalInstallments + 1);
  return maturity && maturity > planned ? maturity : planned;
}

/** 00:00 IST on the 1st of installment n's month: payment and reminders start here. */
export function installmentMonthStart(anchor: Date, n: number): Date {
  const { y, m } = istParts(anchor);
  return ist(y, m + n - 1, 1);
}

/** Whether installment n can be paid now (first installment always; others from the 1st of their month). */
export function canPayInstallment(anchor: Date | null, n: number, now: Date): { allowed: boolean; opensAt?: Date } {
  if (n <= 1 || !anchor) return { allowed: true };
  const opensAt = installmentMonthStart(anchor, n);
  return now >= opensAt ? { allowed: true } : { allowed: false, opensAt };
}
