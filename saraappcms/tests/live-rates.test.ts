import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GOLD_DERIVED_DEFAULTS, addGst, purityChoices, purityForMaterial, purityLabel, rateError, rateIdsToSave, removeGst, roundGoldRate, sortRates, staysZero } from '../src/utils/liveRates.ts';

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

describe('rateIdsToSave', () => {
  const rates = [
    { id: 'g24', material: 'GOLD', purity: '24K' },
    { id: 'g22', material: 'GOLD', purity: '22K' },
    { id: 'g18', material: 'GOLD', purity: '18K' },
    { id: 's', material: 'SILVER', purity: '999' },
  ];
  const edits = { g24: { rate: '130000' }, g22: { rate: 119080 }, g18: { rate: 97500 }, s: { rate: '170000' } };

  it('saves every recalculated gold rate with 24K, but not other metals', () => {
    assert.deepEqual(rateIdsToSave(rates, edits, 'g24'), ['g24', 'g22', 'g18']);
  });
  it('saves only 24K when it was typed in the incl. GST box, even with other gold edits pending', () => {
    assert.deepEqual(rateIdsToSave(rates, edits, 'g24', true), ['g24']);
  });
  it('saves only the chosen row for any other rate', () => {
    assert.deepEqual(rateIdsToSave(rates, edits, 'g22'), ['g22']);
    assert.deepEqual(rateIdsToSave(rates, edits, 's'), ['s']);
  });
  it('skips gold rates that have no unsaved change', () => {
    assert.deepEqual(rateIdsToSave(rates, { g24: { rate: 130000 }, g18: { rate: 97500 } }, 'g24'), ['g24', 'g18']);
  });
});

describe('rateError', () => {
  it('lets 20K, 14K and 9K be 0', () => {
    for (const purity of ['20K', '14K', '9K']) assert.equal(rateError({ material: 'GOLD', purity }, '0'), null);
  });
  it('refuses 0 for 24K, 22K, 18K, silver and platinum', () => {
    const rows = [['GOLD', '24K'], ['GOLD', '22K'], ['GOLD', '18K'], ['SILVER', '999'], ['SILVER', '92.5'], ['PLATINUM', '950']];
    for (const [material, purity] of rows) assert.match(rateError({ material, purity }, 0) ?? '', /cannot be 0/);
    assert.equal(rateError({ material: 'SILVER', purity: '92.5' }, 0), 'SILVER Ornaments price cannot be 0. Please enter the price.');
  });
  it('refuses an empty box and minus numbers for every rate', () => {
    for (const value of ['', undefined, '-5']) assert.match(rateError({ material: 'GOLD', purity: '20K' }, value) ?? '', /valid rate/);
  });
});

describe('staysZero', () => {
  it('keeps a purity that is 0, saved or just typed, when 24K changes', () => {
    assert.equal(staysZero(0), true);
    assert.equal(staysZero(107080, '0'), true);
    assert.equal(staysZero(107080), false);
    assert.equal(staysZero(107080, ''), false);
    assert.equal(staysZero(107080, 108000), false);
  });
});

describe('purityLabel', () => {
  it('shows silver by name and leaves other purities alone', () => {
    assert.equal(purityLabel('999', 'SILVER'), 'Bar');
    assert.equal(purityLabel('92.5', 'silver'), 'Ornaments');
    assert.equal(purityLabel('925'), 'Ornaments');
    assert.equal(purityLabel('22K', 'GOLD'), '22K');
    assert.equal(purityLabel('999', 'GOLD'), '999');
    assert.equal(purityLabel('950', 'PLATINUM'), '950');
  });
});

describe('purityForMaterial', () => {
  it('starts silver on Ornaments and understands names and old codes', () => {
    assert.equal(purityForMaterial('SILVER', '22K'), '92.5');
    assert.equal(purityForMaterial('silver', '925'), '92.5');
    assert.equal(purityForMaterial('SILVER', '999'), '999');
    assert.equal(purityForMaterial('SILVER', 'Bar'), '999');
    assert.equal(purityForMaterial('SILVER', 'ornaments'), '92.5');
  });
  it('drops a silver purity when the material stops being silver', () => {
    assert.equal(purityForMaterial('GOLD', '92.5'), '22K');
    assert.equal(purityForMaterial('PLATINUM', '999'), '950');
    assert.equal(purityForMaterial('GOLD', '18K'), '18K');
  });
});

describe('purity choices of the item table', () => {
  it('each metal has its purities and Fixed', () => {
    assert.deepEqual(purityChoices('GOLD').map((c) => c.value), ['24K', '22K', '20K', '18K', '14K', '9K', 'FIXED']);
    assert.deepEqual(purityChoices('SILVER'), [
      { value: '92.5', label: 'Ornaments' },
      { value: '999', label: 'Bar' },
      { value: 'FIXED', label: 'Fixed' },
    ]);
    assert.deepEqual(purityChoices('PLATINUM').map((c) => c.value), ['950', 'FIXED']);
  });

  it('Fixed stays when the metal changes', () => {
    assert.equal(purityForMaterial('SILVER', 'FIXED'), 'FIXED');
    assert.equal(purityForMaterial('GOLD', 'FIXED'), 'FIXED');
    assert.equal(purityForMaterial('PLATINUM', 'FIXED'), 'FIXED');
  });
});
