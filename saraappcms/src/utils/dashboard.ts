import { compactRupees, formatRupees } from './chartData.ts';
import { showDate, showDayMonth } from './date.ts';

/** The figures of GET /api/dashboard and the words the Dashboard makes of them. No React here, so it can be tested on its own. */

export const PERIODS = [
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
  { days: 365, label: 'Last 12 months' },
] as const;

export const RANGES = ['1M', '3M', '6M', '1Y'] as const;
export type SalesRange = (typeof RANGES)[number];

export interface Figure {
  value: number;
  /** In percent against the period before; null when there was nothing before */
  change: number | null;
}

export type Kind = 'Gold' | 'Diamond' | 'Silver' | 'Other';

export interface DashboardAlert {
  kind: 'LAST_PIECE' | 'NEW_CUSTOMER' | 'BILL_PAYMENT' | 'SIP_PAYMENT' | 'BILL_WAITING' | 'ENQUIRY';
  name: string;
  amount?: number;
  at: string;
}

export interface DashboardOverview {
  days: number;
  sales: Figure;
  orders: Figure;
  average: Figure;
  customers: Figure;
  kinds: { name: Kind; value: number }[];
  grewMost: { name: string; more: number } | null;
  recentCustomers: { name: string; amount: number; at: string }[];
  topProducts: { name: string; photo: string | null; value: number; change: number | null }[];
  stock: { inStock: number; low: number; out: number };
  /** Null for a Supervisor */
  sip: { active: number; paid: number } | null;
  alerts: DashboardAlert[];
}

export interface SalesPoint {
  /** Indian days, "2026-12-31" */
  from: string;
  to: string;
  value: number;
  orders: number;
}

const percent = (value: number) => `${Math.abs(value).toLocaleString('en-IN')}%`;
const before = (days: number) => (days === 365 ? 'previous 12 months' : `previous ${days} days`);

export type Tone = 'up' | 'down' | 'none';

/** "12.5%" and "vs previous 30 days"; `nothing` is said when there was nothing to compare with */
export function changeText(change: number | null, days: number, nothing = 'No earlier sales'): { percent: string; note: string; tone: Tone } {
  if (change === null) return { percent: '', note: nothing, tone: 'none' };
  return { percent: percent(change), note: `vs ${before(days)}`, tone: change > 0 ? 'up' : change < 0 ? 'down' : 'none' };
}

/** Whole percent; something small never looks like nothing */
export function share(value: number, total: number): string {
  if (value <= 0 || total <= 0) return '0%';
  const part = Math.round((value / total) * 100);
  return part === 0 ? 'under 1%' : `${part}%`;
}

/** Up to three facts of the period. A fact without data is left out. */
export function insightsOf({ days, sales, kinds, grewMost }: DashboardOverview): { text: string; tone: Tone }[] {
  const facts: { text: string; tone: Tone }[] = [];
  if (sales.change === 0) facts.push({ text: `Sales are the same as in the ${before(days)}.`, tone: 'none' });
  else if (sales.change !== null) {
    const tone = sales.change > 0 ? 'up' : 'down';
    facts.push({ text: `Sales are ${tone} ${percent(sales.change)} on the ${before(days)}.`, tone });
  }
  const total = kinds.reduce((sum, k) => sum + k.value, 0);
  if (total > 0) {
    const top = kinds.reduce((best, k) => (k.value > best.value ? k : best));
    facts.push({ text: `${top.name === 'Other' ? 'Other products are' : `${top.name} jewellery is`} ${share(top.value, total)} of total sales.`, tone: 'none' });
  }
  if (grewMost) facts.push({ text: `${grewMost.name} grew most of all categories: ${compactRupees(grewMost.more)} more.`, tone: 'up' });
  return facts;
}

/** "Neha Sharma" -> "NS" */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = (word: string) => [...word][0].toUpperCase();
  return first(words[0]) + (words.length > 1 ? first(words[words.length - 1]) : '');
}

/** "2 hrs ago"; the date from two weeks on */
export function ago(at: string, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(at)) / 60_000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (minutes < 1) return 'Just now';
  if (hours < 1) return `${minutes} min ago`;
  if (days < 1) return hours === 1 ? '1 hr ago' : `${hours} hrs ago`;
  if (days < 7) return days === 1 ? '1 day ago' : `${days} days ago`;
  return days < 14 ? '1 week ago' : showDate(at);
}

/** What an alert says and the page it is about */
export function alertLine({ kind, name, amount = 0 }: DashboardAlert): { text: string; tone: 'bad' | 'info' | 'good'; to: string } {
  const who = name || 'no name';
  switch (kind) {
    case 'LAST_PIECE':
      return { text: `Last piece left: ${who}`, tone: 'bad', to: '/stock-ledger' };
    case 'NEW_CUSTOMER':
      return { text: `New customer: ${who}`, tone: 'info', to: '/customers' };
    case 'BILL_PAYMENT':
      return { text: `Payment received: ${formatRupees(amount)} from ${who}`, tone: 'good', to: '/invoices' };
    case 'SIP_PAYMENT':
      return { text: `Gold SIP payment: ${formatRupees(amount)} from ${who}`, tone: 'good', to: '/schemes' };
    case 'BILL_WAITING':
      return { text: `Bill waiting for the cashier: ${formatRupees(amount)}, ${who}`, tone: 'bad', to: '/invoices' };
    case 'ENQUIRY':
      return { text: `New website enquiry: ${who}`, tone: 'info', to: '/website?tab=inquiries' };
  }
}

export function stockOf({ inStock, low, out }: DashboardOverview['stock']): { total: number; percent: number } {
  const total = inStock + low + out;
  return { total, percent: total ? Math.round((inStock / total) * 100) : 0 };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Noon, so that the day is the same in every time zone near India */
const dayText = (day: string) => showDayMonth(`${day}T06:30:00.000Z`);

/** What a point of the sales chart stands for: "2 Dec", "25 Dec to 31 Dec" or "Dec 2026" */
export function spanLabel({ from, to }: Pick<SalesPoint, 'from' | 'to'>, range: SalesRange): string {
  if (range === '1M') return dayText(from);
  if (range === '3M') return `${dayText(from)} to ${dayText(to)}`;
  return `${MONTHS[Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`;
}

/** The short form below the chart: "2 Dec", the first day of the week, or "Dec" */
export const tickLabel = ({ from }: Pick<SalesPoint, 'from'>, range: SalesRange): string =>
  range === '1M' || range === '3M' ? dayText(from) : MONTHS[Number(from.slice(5, 7)) - 1];
