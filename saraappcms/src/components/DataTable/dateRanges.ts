/** Dates of the table filters. A day is a text like "2026-12-20", always in Indian time, whatever the computer is set to. */
const IST = 5.5 * 60 * 60 * 1000;

export function toTime(value: unknown): number | null {
  if (typeof value !== 'string' || value === '') return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}
/** A moment as Indian wall time, readable with the UTC functions of Date */
export const indian = (time: number) => new Date(time + IST);
export const dayOf = (time: number) => indian(time).toISOString().slice(0, 10);

const pad = (n: number) => String(n).padStart(2, '0');
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const parts = (d: string) => [Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))] as const;

const addDays = (d: string, n: number) => {
  const [y, m, dd] = parts(d);
  return day(y, m, dd + n);
};
/** The same day n months ago; 31 March minus one month is the last day of February */
const monthsAgo = (d: string, n: number) => {
  const [y, m, dd] = parts(d);
  const last = new Date(Date.UTC(y, m - n + 1, 0)).getUTCDate();
  return day(y, m - n, Math.min(dd, last));
};
/** The year in which the financial year (1 April to 31 March) of this day starts */
const financialYear = (d: string) => {
  const [y, m] = parts(d);
  return m >= 3 ? y : y - 1;
};

interface Range {
  from: string;
  to: string;
}
export const DATE_PRESETS: Array<{ id: string; group: string; label: string; range: (today: string) => Range }> = [
  { id: 'today', group: 'Quick', label: 'Today', range: (t) => ({ from: t, to: t }) },
  { id: 'yesterday', group: 'Quick', label: 'Yesterday', range: (t) => ({ from: addDays(t, -1), to: addDays(t, -1) }) },
  { id: '7d', group: 'Quick', label: 'Last 7 days', range: (t) => ({ from: addDays(t, -6), to: t }) },
  { id: 'this-month', group: 'Month', label: 'This month', range: (t) => ({ from: `${t.slice(0, 8)}01`, to: t }) },
  {
    id: 'last-month',
    group: 'Month',
    label: 'Last month',
    range: (t) => {
      const [y, m] = parts(t);
      return { from: day(y, m - 1, 1), to: day(y, m, 0) };
    },
  },
  { id: '1m', group: 'Month', label: 'Last 1 month', range: (t) => ({ from: monthsAgo(t, 1), to: t }) },
  { id: '3m', group: 'Month', label: 'Last 3 months', range: (t) => ({ from: monthsAgo(t, 3), to: t }) },
  { id: '6m', group: 'Month', label: 'Last 6 months', range: (t) => ({ from: monthsAgo(t, 6), to: t }) },
  { id: '1y', group: 'Year', label: 'Last 1 year', range: (t) => ({ from: monthsAgo(t, 12), to: t }) },
  { id: '5y', group: 'Year', label: 'Last 5 years', range: (t) => ({ from: monthsAgo(t, 60), to: t }) },
  { id: 'this-fy', group: 'Year', label: 'This financial year', range: (t) => ({ from: `${financialYear(t)}-04-01`, to: t }) },
  { id: 'last-fy', group: 'Year', label: 'Last financial year', range: (t) => ({ from: `${financialYear(t) - 1}-04-01`, to: `${financialYear(t)}-03-31` }) },
];

/** "2026-12-20" -> "20/12/2026" */
export const showDay = (d: string) => d.split('-').reverse().join('/');
export const showTime = (time: number) => {
  const t = indian(time);
  return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
};
