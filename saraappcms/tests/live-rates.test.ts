import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GOLD_DERIVED_DEFAULTS, addGst, removeGst, roundGoldRate, sortRates } from '../src/utils/liveRates.ts';

describe('roundGoldRate', () => {
  it('rounds down when the last digit is 0-2', () => {
    assert.equal(roundGoldRate(120450), 120450);
    assert.equal(roundGoldRate(120451), 120450);
    assert.equal(roundGoldRate(120452), 120450);
    assert.equal(roundGoldRate(120452.9), 120450);
  });
  it('rounds up when the last digit is 3-9', () => {
    assert.equal(roundGoldRate(120453), 120460);
    assert.equal(roundGoldRate(120454), 120460);
    assert.equal(roundGoldRate(120459), 120460);
  });
  it('derives 22K from 24K with hallmark fineness', () => {
    // 131500 x 91.6% = 120454 -> 120460
    assert.equal(roundGoldRate((131500 * GOLD_DERIVED_DEFAULTS['22K']) / 100), 120460);
  });
});

describe('sortRates', () => {
  it('orders rates in the business sequence with unknown materials last', () => {
    const input = [
      { material: 'DIAMOND', purity: 'VVS-EF' },
      { material: 'SILVER', purity: '92.5' },
      { material: 'GOLD', purity: '18K' },
      { material: 'PLATINUM', purity: '950' },
      { material: 'GOLD', purity: '24K' },
      { material: 'GOLD', purity: '9K' },
      { material: 'SILVER', purity: '999' },
      { material: 'GOLD', purity: '22K' },
      { material: 'GOLD', purity: '14K' },
      { material: 'GOLD', purity: '20K' },
    ];
    assert.deepEqual(
      sortRates(input).map((r) => `${r.material} ${r.purity}`),
      ['GOLD 24K', 'GOLD 22K', 'GOLD 20K', 'GOLD 18K', 'GOLD 14K', 'GOLD 9K', 'SILVER 999', 'SILVER 92.5', 'PLATINUM 950', 'DIAMOND VVS-EF'],
    );
  });
});

describe('GST handling for 24K', () => {
  it('removes 3% GST and rounds with the gold rule', () => {
    // 131500 / 1.03 = 127669.90 -> 127670
    assert.equal(removeGst(131500, 3), 127670);
  });
  it('derives 22K from the rounded 24K excl. GST', () => {
    // 127670 x 91.6% = 116945.72 -> 116950
    assert.equal(roundGoldRate((removeGst(131500, 3) * GOLD_DERIVED_DEFAULTS['22K']) / 100), 116950);
  });
  it('adds GST for display', () => {
    assert.equal(addGst(127670, 3), 131500);
  });
});
