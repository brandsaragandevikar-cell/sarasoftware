/**
 * Pure helpers for the Suvarna Samruddhi "Illustrative Gold Accumulation Example" table.
 *
 * Source rules (see SARA_Gold_Accumulation_Rate_Integration_Requirements.md):
 *  - Only All India Bullion (AIB) India-wide historical data, 24K/999 per 10 g.
 *  - 22K is derived per day as 24K x 0.916, then averaged per calendar month.
 *  - Window is calculated in Asia/Kolkata: on the 1st, the previous 10 completed months;
 *    from the 2nd onwards, the current month plus the previous 9.
 *  - No interpolation, no weekend records, no reuse of another month's rate.
 */

export const AIB_SOURCE_NAME = 'All India Bullion';
export const AIB_BASE_URL = 'https://allindiabullion.com';
export const AIB_HISTORY_URL = `${AIB_BASE_URL}/gold-rate-history`;
export const AIB_SOURCE_PURITY = '24K/999';
export const PURITY_22K_FACTOR = 0.916;
export const IST_TIMEZONE = 'Asia/Kolkata';
export const GEOGRAPHIC_SCOPE = 'India-wide';
export const SOURCE_SCOPE = 'national';

const IST_OFFSET_MS = 330 * 60 * 1000; // IST has no daylight saving

/** Sanity range for a 24K/999 rate per 10 g in INR (override with env for future price levels). */
export const RATE_24K_MIN_PER_10G = Number(process.env.AIB_RATE_MIN_PER_10G || 20_000);
export const RATE_24K_MAX_PER_10G = Number(process.env.AIB_RATE_MAX_PER_10G || 1_000_000);

const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type YearMonth = { year: number; month: number }; // month: 1-12

export type IstDate = { year: number; month: number; day: number };

export function istToday(now: Date = new Date()): IstDate {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

const pad = (n: number) => String(n).padStart(2, '0');

export function monthKey(ym: YearMonth): string {
  return `${ym.year}-${pad(ym.month)}`;
}

export function monthLabel(ym: YearMonth): string {
  return `${MONTH_SHORT[ym.month - 1]} ${ym.year}`;
}

export function isoDate(d: IstDate): string {
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

export function addMonths(ym: YearMonth, delta: number): YearMonth {
  const index = ym.year * 12 + (ym.month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function daysInMonth(ym: YearMonth): number {
  return new Date(Date.UTC(ym.year, ym.month, 0)).getUTCDate();
}

export type AccumulationWindow = {
  months: YearMonth[];
  rule: 'previous_10_completed' | 'current_plus_previous';
  today: string;
  windowStart: string;
  windowEnd: string;
  /** The month still in progress (rule B only); its average covers days published so far. */
  inProgressMonth: string | null;
};

/** Rule A (1st of month): previous N completed months. Rule B (2nd+): current month + previous N-1. */
export function accumulationWindow(now: Date = new Date(), count = 10): AccumulationWindow {
  const today = istToday(now);
  const current: YearMonth = { year: today.year, month: today.month };
  const isFirstDay = today.day === 1;
  const last = isFirstDay ? addMonths(current, -1) : current;
  const months = Array.from({ length: count }, (_, i) => addMonths(last, i - (count - 1)));
  const windowEnd = isFirstDay
    ? isoDate({ ...last, day: daysInMonth(last) })
    : isoDate(today);
  return {
    months,
    rule: isFirstDay ? 'previous_10_completed' : 'current_plus_previous',
    today: isoDate(today),
    windowStart: `${monthKey(months[0])}-01`,
    windowEnd,
    inProgressMonth: isFirstDay ? null : monthKey(current),
  };
}

/* ---------------------------------- AIB parsing ---------------------------------- */

export type AibDailyRecord = {
  date: string; // YYYY-MM-DD (IST trading day as published)
  rate24kPer10g: number;
  rawRow: string;
};

export type AibParseResult = {
  records: AibDailyRecord[];
  rejected: { reason: string; rawRow: string }[];
};

export class AibParseError extends Error {}

function decodeEntities(s: string): string {
  return s
    .replace(/&#8377;|&#x20b9;|&#x20B9;|&inr;/gi, '₹')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&#8722;|&minus;|&#x2212;/gi, '−')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)));
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function parseTextDate(text: string): string | null {
  const m = text.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/);
  if (!m) return null;
  const monthIdx = MONTH_NAMES.findIndex((n) => n.startsWith(m[2].toLowerCase().slice(0, 3)));
  if (monthIdx < 0) return null;
  return `${m[3]}-${pad(monthIdx + 1)}-${pad(Number(m[1]))}`;
}

function isRealDate(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Picks the daily gold table (24K/999, "per 10 g") from an AIB month page; silver uses "per kg". */
function findGoldTable(html: string): string {
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  const gold = tables.find((t) => {
    const text = stripTags(t).toLowerCase();
    return /per\s*10\s*g/.test(text) && !/per\s*kg/.test(text);
  });
  if (!gold) throw new AibParseError('AIB page structure changed: daily gold (per 10 g) table not found');
  return gold;
}

/**
 * Parses one AIB month page (https://allindiabullion.com/gold-rate-history/YYYY-MM).
 * Only rows dated inside `ym` with a valid positive 24K rate in the sanity range are returned.
 */
export function parseAibMonthPage(html: string, ym: YearMonth): AibParseResult {
  const table = findGoldTable(html);
  const rows = table.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
  const prefix = `${monthKey(ym)}-`;
  const seen = new Set<string>();
  const result: AibParseResult = { records: [], rejected: [] };

  for (const row of rows) {
    if (/<th[\s>]/i.test(row) && !/<td[\s>]/i.test(row)) continue; // header row
    const cells = (row.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) ?? []).map(stripTags);
    if (cells.length < 2) continue;

    const anchor = row.match(/(?:href="#|id=")(\d{4}-\d{2}-\d{2})"/i)?.[1];
    const date = anchor ?? parseTextDate(cells[0]);
    const rawRow = cells.join(' | ');
    if (!date || !isRealDate(date)) {
      result.rejected.push({ reason: 'unreadable date', rawRow });
      continue;
    }
    if (!date.startsWith(prefix)) {
      result.rejected.push({ reason: `date outside ${monthKey(ym)}`, rawRow });
      continue;
    }
    if (seen.has(date)) {
      result.rejected.push({ reason: 'duplicate date', rawRow });
      continue;
    }

    // The rate cell is the first cell after the date that starts with ₹ (the change cell starts with +/−).
    const rateCell = cells.slice(1).find((c) => /^₹\s*[\d,]+(\.\d+)?$/.test(c));
    const rate = rateCell ? Number(rateCell.replace(/[₹,\s]/g, '')) : NaN;
    if (!Number.isFinite(rate) || rate <= 0) {
      result.rejected.push({ reason: 'missing or non-numeric rate', rawRow });
      continue;
    }
    if (rate < RATE_24K_MIN_PER_10G || rate > RATE_24K_MAX_PER_10G) {
      result.rejected.push({ reason: `rate ${rate} outside sanity range`, rawRow });
      continue;
    }
    seen.add(date);
    result.records.push({ date, rate24kPer10g: rate, rawRow });
  }

  result.records.sort((a, b) => a.date.localeCompare(b.date));
  return result;
}

/* ------------------------------- Monthly averaging ------------------------------- */

export function to22kPer10g(rate24kPer10g: number): number {
  return rate24kPer10g * PURITY_22K_FACTOR;
}

export type MonthlyAverage = {
  average22kPer10g: number | null;
  recordCount: number;
  firstObservedDate: string | null;
  lastObservedDate: string | null;
};

/** Arithmetic mean of the daily 22K values; zero valid records => null (never 0, never guessed). */
export function monthlyAverage(daily: { date: string; rate22kPer10g: number }[]): MonthlyAverage {
  const valid = daily
    .filter((d) => Number.isFinite(d.rate22kPer10g) && d.rate22kPer10g > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (valid.length === 0) {
    return { average22kPer10g: null, recordCount: 0, firstObservedDate: null, lastObservedDate: null };
  }
  const sum = valid.reduce((s, d) => s + d.rate22kPer10g, 0);
  return {
    average22kPer10g: Math.round((sum / valid.length) * 100) / 100,
    recordCount: valid.length,
    firstObservedDate: valid[0].date,
    lastObservedDate: valid[valid.length - 1].date,
  };
}

/** ISO timestamp rendered in IST, e.g. 2026-12-14T13:05:00+05:30. */
export function istIsoString(now: Date = new Date()): string {
  const s = new Date(now.getTime() + IST_OFFSET_MS).toISOString();
  return `${s.slice(0, 19)}+05:30`;
}
