import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compactRupees, formatRupees, goldRateTrend, productsByCategory } from '../src/utils/chartData.ts';

describe('productsByCategory', () => {
  const list = (name: string, n: number, status = 'ACTIVE') => Array.from({ length: n }, () => ({ status, category: { name } }));
  it('counts active products, largest first', () => {
    assert.deepEqual(productsByCategory([...list('Chain', 2), ...list('Rings', 3), ...list('Rings', 5, 'INACTIVE'), { category: null }]), [
      { name: 'Rings', value: 3 },
      { name: 'Chain', value: 2 },
      { name: 'No category', value: 1 },
    ]);
  });
  it('adds the small ones up as Other', () => {
    assert.deepEqual(productsByCategory([...list('A', 3), ...list('B', 2), ...list('C', 1), ...list('D', 1)], 2), [
      { name: 'A', value: 3 },
      { name: 'B', value: 2 },
      { name: 'Other', value: 2 },
    ]);
  });
});

describe('goldRateTrend', () => {
  const at = (day: number, hour = 12) => new Date(2026, 11, day, hour);
  const change = (purity: string, new_rate: number, d: Date, material = 'GOLD') => ({ new_rate, created_at: d.toISOString(), rate: { material, purity } });
  const now = at(17).getTime();

  it('keeps the last change of a day, carries rates forward and ends now', () => {
    const history = [change('22K', 115000, at(15)), change('24K', 128000, at(13, 9)), change('24K', 128550, at(13, 16)), change('999', 168050, at(14), 'SILVER')];
    assert.deepEqual(goldRateTrend(history, now), [
      { time: at(13, 16).getTime(), k24: 128550 },
      { time: at(15).getTime(), k24: 128550, k22: 115000 },
      { time: now, k24: 128550, k22: 115000 },
    ]);
  });
  it('starts with the rate in force before the period and reads old per-gram entries', () => {
    const points = goldRateTrend([change('24K', 12000, at(1)), change('24K', 128550, at(13))], now, 7);
    assert.deepEqual(points.map((p) => p.k24), [120000, 128550, 128550]);
    assert.equal(points[0].time, now - 7 * 86_400_000);
  });
  it('is empty without gold changes', () => {
    assert.deepEqual(goldRateTrend([], now), []);
  });
});

describe('rupee formats', () => {
  it('uses Indian grouping, lakh and crore', () => {
    assert.equal(formatRupees(128550), '₹1,28,550');
    assert.equal(compactRupees(5000), '₹5,000');
    assert.equal(compactRupees(250000), '₹2.5 L');
    assert.equal(compactRupees(12500000), '₹1.25 Cr');
  });
});
