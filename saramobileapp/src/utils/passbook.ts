import type { SchemeSummary } from '../services/schemesApi';

/** Scheme statuses that count as "enrolled" for the You-screen Passbook card. */
export const ENROLLED_SCHEME_STATUSES = [
  'PAYMENT_PENDING',
  'ACTIVE',
  'COMPLETED',
  'MATURED',
  'CANCELLATION_REQUESTED',
];

export const isEnrolledScheme = (s: Pick<SchemeSummary, 'status'>) =>
  ENROLLED_SCHEME_STATUSES.includes(s.status);

/** The scheme to feature on the card: enrolled, with the nearest upcoming due date first. */
export function pickFeaturedScheme<T extends Pick<SchemeSummary, 'status' | 'nextDueDate' | 'createdAt'>>(
  schemes: T[],
): T | null {
  const enrolled = schemes.filter(isEnrolledScheme);
  if (enrolled.length === 0) return null;
  const dueTime = (s: T) => (s.nextDueDate ? new Date(s.nextDueDate).getTime() : Number.POSITIVE_INFINITY);
  return [...enrolled].sort(
    (a, b) => dueTime(a) - dueTime(b) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )[0];
}

/** Order schemes for the passbook tabs: enrolled ones first (nearest due), then closed/cancelled, newest first. */
export function sortSchemesForPassbook<T extends Pick<SchemeSummary, 'status' | 'nextDueDate' | 'createdAt'>>(
  schemes: T[],
): T[] {
  const rank = (s: T) => (isEnrolledScheme(s) ? 0 : 1);
  const dueTime = (s: T) => (s.nextDueDate ? new Date(s.nextDueDate).getTime() : Number.POSITIVE_INFINITY);
  return [...schemes].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      dueTime(a) - dueTime(b) ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

const IST: Intl.DateTimeFormatOptions = { timeZone: 'Asia/Kolkata' };

/** "05 Oct 2026" in India time. */
export function formatPassbookDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { ...IST, day: '2-digit', month: 'short', year: 'numeric' });
}

/** Due window, e.g. "1–10 Dec 2026". */
export function formatDueWindow(start: string | null | undefined, end: string | null | undefined): string {
  if (!end) return '—';
  const e = new Date(end);
  if (Number.isNaN(e.getTime())) return '—';
  const endDay = e.toLocaleDateString('en-IN', { ...IST, day: 'numeric' });
  const monthYear = e.toLocaleDateString('en-IN', { ...IST, month: 'short', year: 'numeric' });
  if (!start) return `By ${endDay} ${monthYear}`;
  const st = new Date(start);
  const startDay = st.toLocaleDateString('en-IN', { ...IST, day: 'numeric' });
  const startMonthYear = st.toLocaleDateString('en-IN', { ...IST, month: 'short', year: 'numeric' });
  // Window crossing a month end, e.g. "28 Feb – 5 Mar 2027"
  if (startMonthYear !== monthYear) {
    const startDayMonth = st.toLocaleDateString('en-IN', { ...IST, day: 'numeric', month: 'short' });
    return `${startDayMonth} – ${endDay} ${monthYear}`;
  }
  return `${startDay}–${endDay} ${monthYear}`;
}

export const formatINR = (value: number): string => `₹${Math.round(value).toLocaleString('en-IN')}`;
