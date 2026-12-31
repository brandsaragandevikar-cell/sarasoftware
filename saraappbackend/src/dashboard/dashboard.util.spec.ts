import { describe, expect, it } from 'vitest';
import { changePct, itemKind, periodWindow, rangeStart, salesPoints } from './dashboard.util';

// 31 December 2026, 1:00 at night in India: in UTC it is still the 30th
const NOW = new Date('2026-12-30T19:30:00.000Z');

describe('periodWindow', () => {
  it('takes whole Indian days, today included', () => {
    expect(periodWindow(30, NOW)).toEqual({
      from: new Date('2026-12-01T18:30:00.000Z'), // 2 December, 0:00 in India
      to: NOW,
      before: new Date('2026-11-01T18:30:00.000Z'), // 2 November, 0:00 in India
    });
  });
});

describe('changePct', () => {
  it('has one decimal', () => {
    expect(changePct(112.5, 100)).toBe(12.5);
    expect(changePct(2, 3)).toBe(-33.3);
    expect(changePct(0, 50)).toBe(-100);
  });
  it('is nothing when there was nothing before', () => {
    expect(changePct(5, 0)).toBeNull();
    expect(changePct(0, 0)).toBeNull();
  });
});

describe('itemKind', () => {
  it.each([
    ['GOLD', 0, 'Gold'],
    ['gold', 0, 'Gold'],
    ['GOLD', 0.2, 'Diamond'],
    ['DIAMOND', 0, 'Diamond'],
    ['SILVER', 0, 'Silver'],
    ['PLATINUM', 0, 'Other'],
    [null, 0, 'Other'],
  ])('%s with %s ct is %s', (material, ct, kind) => {
    expect(itemKind(material, ct)).toBe(kind);
  });
});

describe('salesPoints', () => {
  const days = [
    { day: '2026-01-15', value: 500, orders: 1 },
    { day: '2026-12-02', value: 100, orders: 1 },
    { day: '2026-12-31', value: 300, orders: 2 },
  ];
  const sum = (points: { value: number; orders: number }[]) => points.reduce((s, p) => [s[0] + p.value, s[1] + p.orders], [0, 0]);

  it('1M: one point for each of 30 days, 0 without a sale', () => {
    const points = salesPoints(days, '1M', NOW);
    expect(points).toHaveLength(30);
    expect(points[0]).toEqual({ from: '2026-12-02', to: '2026-12-02', value: 100, orders: 1 });
    expect(points[1]).toEqual({ from: '2026-12-03', to: '2026-12-03', value: 0, orders: 0 });
    expect(points[29]).toEqual({ from: '2026-12-31', to: '2026-12-31', value: 300, orders: 2 });
  });
  it('3M: 13 weeks, the last one ends today', () => {
    const points = salesPoints(days, '3M', NOW);
    expect(points).toHaveLength(13);
    expect(points[0].from).toBe('2026-10-02');
    expect(points[12]).toEqual({ from: '2026-12-25', to: '2026-12-31', value: 300, orders: 2 });
    expect(sum(points)).toEqual([400, 3]);
  });
  it('6M and 1Y: calendar months with this one', () => {
    const half = salesPoints(days, '6M', NOW);
    expect(half.map((p) => p.from)).toEqual(['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01']);
    expect(half[5]).toEqual({ from: '2026-12-01', to: '2026-12-31', value: 400, orders: 3 });
    const year = salesPoints(days, '1Y', NOW);
    expect(year).toHaveLength(12);
    expect(year[0]).toEqual({ from: '2026-01-01', to: '2026-01-31', value: 500, orders: 1 });
    expect(sum(year)).toEqual([900, 4]);
  });
  it('reads the bills from the first point on', () => {
    expect(rangeStart('1M', NOW)).toEqual(new Date('2026-12-01T18:30:00.000Z'));
    expect(rangeStart('3M', NOW)).toEqual(new Date('2026-10-01T18:30:00.000Z'));
    expect(rangeStart('1Y', NOW)).toEqual(new Date('2025-12-31T18:30:00.000Z'));
  });
});
