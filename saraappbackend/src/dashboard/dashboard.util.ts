/** Periods, comparisons and chart points of the Dashboard. No database here, so it can be tested on its own. */

export const PERIODS = [7, 30, 90, 365] as const;
export type PeriodDays = (typeof PERIODS)[number];

export const RANGES = ['1M', '3M', '6M', '1Y'] as const;
export type SalesRange = (typeof RANGES)[number];

export type ItemKind = 'Gold' | 'Diamond' | 'Silver' | 'Other';

export interface SalesDay {
  /** Indian day, "2026-12-31" */
  day: string;
  value: number;
  orders: number;
}

export interface SalesPoint {
  from: string;
  to: string;
  value: number;
  orders: number;
}

const DAY = 86_400_000;
const INDIA = 330 * 60_000; // India has no summer time

const indiaDay = (when: Date) => new Date(when.getTime() + INDIA).toISOString().slice(0, 10);
/** 0:00 in India on that day */
const startOf = (day: string) => new Date(Date.parse(`${day}T00:00:00.000Z`) - INDIA);
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00.000Z`) + days * DAY).toISOString().slice(0, 10);
/** The first day of the month `months` after the month of `day` */
const monthStart = (day: string, months = 0) => {
  const [year, month] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
};

/** The last `days` Indian days with today, and the start of the same number of days before them */
export function periodWindow(days: PeriodDays, now: Date): { from: Date; to: Date; before: Date } {
  const from = startOf(addDays(indiaDay(now), 1 - days));
  return { from, to: now, before: new Date(from.getTime() - days * DAY) };
}

/** 112.5 against 100 is 12.5. Nothing before means there is nothing to compare with. */
export function changePct(now: number, before: number): number | null {
  return before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null;
}

/** An item with diamonds is diamond jewellery, whatever its metal */
export function itemKind(material: string | null, diamondCt: number): ItemKind {
  const metal = (material ?? '').trim().toUpperCase();
  if (diamondCt > 0 || metal === 'DIAMOND') return 'Diamond';
  if (metal === 'GOLD') return 'Gold';
  if (metal === 'SILVER') return 'Silver';
  return 'Other';
}

/** The first and last day of each point of the chart, oldest first */
function spans(range: SalesRange, now: Date): Array<{ from: string; to: string }> {
  const today = indiaDay(now);
  if (range === '1M') return Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day) => ({ from: day, to: day }));
  if (range === '3M') return Array.from({ length: 13 }, (_, i) => addDays(today, (i - 12) * 7)).map((to) => ({ from: addDays(to, -6), to }));
  const months = range === '6M' ? 6 : 12;
  return Array.from({ length: months }, (_, i) => ({
    from: monthStart(today, i + 1 - months),
    to: addDays(monthStart(today, i + 2 - months), -1),
  }));
}

/** From this time on the chart needs the bills */
export const rangeStart = (range: SalesRange, now: Date): Date => startOf(spans(range, now)[0].from);

/** Adds the days up to the points of the chart: days for 1M, weeks for 3M, months for 6M and 1Y */
export function salesPoints(days: SalesDay[], range: SalesRange, now: Date): SalesPoint[] {
  return spans(range, now).map((span) => {
    const inside = days.filter((d) => d.day >= span.from && d.day <= span.to);
    return {
      ...span,
      value: Math.round(inside.reduce((sum, d) => sum + d.value, 0) * 100) / 100,
      orders: inside.reduce((sum, d) => sum + d.orders, 0),
    };
  });
}
