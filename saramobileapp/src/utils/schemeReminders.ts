import type { SchemeSummary } from '../services/schemesApi';

/**
 * Gold SIP installment reminders.
 * From the 1st of the month in which a scheme's next installment falls (India time) until it is paid,
 * the customer sees a banner/bell badge in the app and gets phone notifications every few days.
 */

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export interface InstallmentReminder {
  schemeId: string;
  schemeNumber: string;
  installmentNumber: number;
  amount: number;
  /** e.g. "February" */
  monthLabel: string;
  /** 00:00 IST on the 1st of the installment's month */
  remindFrom: Date;
  message: string;
}

/** 00:00 IST on the 1st of the month containing `d` (as seen in India). */
export function istMonthStart(d: Date): Date {
  const s = new Date(d.getTime() + IST_OFFSET_MS);
  return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), 1) - IST_OFFSET_MS);
}

export function ordinal(n: number): string {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** The next unpaid installment of every active scheme, once its month has started. */
export function computeDueReminders(
  schemes: Pick<
    SchemeSummary,
    'id' | 'schemeNumber' | 'status' | 'totalInstallmentsPaid' | 'monthlyInstallment' | 'nextDueDate'
  >[],
  now: Date,
  totalInstallments = 10,
): InstallmentReminder[] {
  const out: InstallmentReminder[] = [];
  for (const s of schemes) {
    if (s.status !== 'ACTIVE' || !s.nextDueDate) continue;
    if (s.totalInstallmentsPaid < 1 || s.totalInstallmentsPaid >= totalInstallments) continue;
    const due = new Date(s.nextDueDate);
    if (Number.isNaN(due.getTime())) continue;
    const remindFrom = istMonthStart(due);
    if (now < remindFrom) continue;
    const installmentNumber = s.totalInstallmentsPaid + 1;
    const monthLabel = due.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'long' });
    const amount = `₹${Math.round(s.monthlyInstallment).toLocaleString('en-IN')}`;
    out.push({
      schemeId: s.id,
      schemeNumber: s.schemeNumber,
      installmentNumber,
      amount: s.monthlyInstallment,
      monthLabel,
      remindFrom,
      message: `Please pay your ${ordinal(installmentNumber)} installment (${amount}) for ${monthLabel} to continue your Gold SIP ${s.schemeNumber}.`,
    });
  }
  return out;
}

/** Phone notification times for one scheme: 10:00 IST on the 1st, then every 3 days, future times only. */
export function reminderNotificationTimes(nextDueDate: Date, now: Date, max = 6): Date[] {
  const start = istMonthStart(nextDueDate).getTime() + 10 * 60 * 60 * 1000; // 10:00 IST
  const times: Date[] = [];
  for (let i = 0; times.length < max && i < 20; i++) {
    const t = new Date(start + i * 3 * 24 * 60 * 60 * 1000);
    if (t > now) times.push(t);
  }
  return times;
}
