import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAccumulationTable } from '../src/lib/schemes/goldAccumulation.ts';

const SAMPLE = [13835, 14005, 14990, 13200, 13460, 14685, 13905, 12790, 11810, 11870];
const payload = (rates: (number | null)[]) => ({
  months: rates.map((r, i) => ({ month: i + 1, rate_per_gram: r, rate_per_10g: r === null ? null : r * 10 })),
});

describe('Illustrative gold accumulation table (CMS rates)', () => {
  it('shows each month’s 22K rate per 10 gm and grams = savings / rate x 10', () => {
    const t = buildAccumulationTable(payload(SAMPLE));
    assert.equal(t.rows.length, 10);
    assert.equal(t.rows[0].ratePer10Gm, 138350);
    assert.equal(t.rows[0].goldWeightGm?.toFixed(3), '0.361');
    assert.equal(t.totalSavings, 50000);
    assert.equal(t.complete, true);
  });

  it('keeps a month without a rate as unavailable and the total as partial', () => {
    const t = buildAccumulationTable(payload(SAMPLE.map((r, i) => (i === 2 ? null : r))));
    assert.equal(t.rows[2].ratePer10Gm, null);
    assert.equal(t.rows[2].goldWeightGm, null);
    assert.equal(t.unavailableCount, 1);
    assert.equal(t.complete, false);
  });

  it('never invents rates when the backend is unreachable', () => {
    const t = buildAccumulationTable(null);
    assert.ok(t.rows.every((r) => r.ratePer10Gm === null && r.goldWeightGm === null));
  });
});
