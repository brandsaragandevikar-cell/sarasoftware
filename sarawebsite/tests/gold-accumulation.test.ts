import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAccumulationTable, formatIstTimestamp } from '../src/lib/schemes/goldAccumulation.ts';

const month = (i: number, rate: number | null, status = 'available') => ({
  month: `2026-${String(i + 3).padStart(2, '0')}`,
  label: `M${i + 1}`,
  average_rate_per_10g: rate,
  record_count: rate ? 20 : 0,
  status: rate ? status : 'unavailable',
});

describe('Illustrative gold accumulation table (All India Bullion)', () => {
  it('computes grams from each month’s 22K average (savings / rate x 10)', () => {
    const months = Array.from({ length: 10 }, (_, i) => month(i, 100000));
    const t = buildAccumulationTable({ months, last_synced_at: '2026-12-14T13:05:00+05:30' });
    assert.equal(t.rows.length, 10);
    assert.equal(t.rows[0].goldWeightGm, 0.5);
    assert.equal(t.totalSavings, 50000);
    assert.equal(t.totalGoldGm.toFixed(3), '5.000');
    assert.equal(t.complete, true);
  });

  it('keeps unavailable months in place and marks the total as partial', () => {
    const months = Array.from({ length: 10 }, (_, i) => month(i, i === 2 ? null : 100000, i === 9 ? 'partial' : 'available'));
    const t = buildAccumulationTable({ months });
    assert.equal(t.rows[2].ratePer10Gm, null);
    assert.equal(t.rows[2].goldWeightGm, null);
    assert.equal(t.rows[2].status, 'unavailable');
    assert.equal(t.unavailableCount, 1);
    assert.equal(t.complete, false);
    assert.equal(t.hasPartialMonth, true);
    assert.equal(t.totalGoldGm.toFixed(3), '4.500');
  });

  it('never invents rates when the backend is unreachable', () => {
    const t = buildAccumulationTable(null);
    assert.equal(t.loaded, false);
    assert.equal(t.rows.length, 10);
    assert.ok(t.rows.every((r) => r.ratePer10Gm === null && r.goldWeightGm === null));
  });

  it('formats the last-updated time in IST', () => {
    assert.match(formatIstTimestamp('2026-12-14T07:35:00Z') ?? '', /14 Dec 2026.*1:05.*IST/i);
  });
});
