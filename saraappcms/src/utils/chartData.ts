import { indiaDay } from './date.ts';

/** Turns API data into the rows the CMS charts draw. No React here, so it can be tested on its own. */

export interface NamedValue {
  name: string;
  value: number;
}

/** Largest first; everything after `top` is added up as "Other". */
export function productsByCategory(
  products: { status?: string; category?: { name?: string } | null }[],
  top = 10,
): NamedValue[] {
  const counts = new Map<string, number>();
  for (const p of products) {
    if ((p.status ?? 'ACTIVE') !== 'ACTIVE') continue;
    const name = p.category?.name || 'No category';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const sorted = [...counts].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
  const rest = sorted.slice(top).reduce((sum, c) => sum + c.value, 0);
  return rest > 0 ? [...sorted.slice(0, top), { name: 'Other', value: rest }] : sorted;
}

export interface RateChange {
  new_rate: number | string;
  created_at: string;
  rate?: { material: string; purity: string } | null;
}

export interface RatePoint {
  time: number;
  k24?: number;
  k22?: number;
}

const DAY = 86_400_000;

/** Older entries were saved per gram; no gold rate per 10 gm is below Rs 25,000. */
const per10Gm = (rate: number) => (rate < 25_000 ? rate * 10 : rate);

/**
 * Gold 24K and 22K rate per 10 gm: the last value of each day that had a change, carried forward
 * until the next change, from `days` ago up to now.
 */
export function goldRateTrend(history: RateChange[], now: number, days = 90): RatePoint[] {
  const start = now - days * DAY;
  const changes = history
    .filter((h) => h.rate?.material?.toUpperCase() === 'GOLD' && Number(h.new_rate) > 0)
    .map((h) => ({ time: new Date(h.created_at).getTime(), purity: h.rate!.purity.toUpperCase(), rate: per10Gm(Number(h.new_rate)) }))
    .filter((h) => (h.purity === '24K' || h.purity === '22K') && h.time <= now)
    .sort((a, b) => a.time - b.time);
  if (changes.length === 0) return [];

  const current: { k24?: number; k22?: number } = {};
  const byDay = new Map<string, RatePoint>();
  let before: RatePoint | undefined;
  for (const c of changes) {
    current[c.purity === '24K' ? 'k24' : 'k22'] = c.rate;
    if (c.time < start) before = { time: start, ...current };
    else byDay.set(indiaDay(c.time), { time: c.time, ...current });
  }
  return [...(before ? [before] : []), ...byDay.values(), { time: now, ...current }];
}

const rupees = (value: number, digits: number) => value.toLocaleString('en-IN', { maximumFractionDigits: digits });

/** Full Indian format: 128550 -> "₹1,28,550". */
export const formatRupees = (value: number) => `₹${rupees(value, 0)}`;

/** Short form for axes and bar labels: 250000 -> "₹2.5 L", 12500000 -> "₹1.25 Cr". */
export function compactRupees(value: number): string {
  if (value >= 1e7) return `₹${rupees(value / 1e7, 2)} Cr`;
  if (value >= 1e5) return `₹${rupees(value / 1e5, 2)} L`;
  return formatRupees(value);
}
