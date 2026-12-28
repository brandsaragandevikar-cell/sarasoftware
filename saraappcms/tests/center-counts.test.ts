import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { centerCards, centerCounts } from '../src/utils/centerCounts.ts';

const at = (center?: unknown) => ({ metadata: center === undefined ? { Item: 'RING' } : { 'Center Name': center } });

describe('products in each center', () => {
  it('counts each center once, in A to Z order, and the products without a center last', () => {
    assert.deepEqual(centerCounts([at('WAG'), at('DAN'), at(), at(' DAN '), at('SIL'), at('DAN')]), [
      { center: 'DAN', count: 3 },
      { center: 'SIL', count: 1 },
      { center: 'WAG', count: 1 },
      { center: null, count: 1 },
    ]);
  });

  it('has nothing for "no center" when every product has one', () => {
    assert.deepEqual(centerCounts([at('DAN')]), [{ center: 'DAN', count: 1 }]);
    assert.deepEqual(centerCounts([]), []);
  });

  it('counts an Excel error, an empty text and missing tag details as no center', () => {
    assert.deepEqual(centerCounts([at('#N/A'), at(''), { metadata: null }, {}]), [{ center: null, count: 4 }]);
  });

  it('gives one card for each center, and together they are all products', () => {
    const products = [at('WAG'), at('DAN'), at(), at('DAN')];
    const cards = centerCards(products);
    assert.deepEqual(cards, [{ label: 'Center: DAN', value: 2 }, { label: 'Center: WAG', value: 1 }, { label: 'No Center Name', value: 1 }]);
    assert.equal(cards.reduce((sum, c) => sum + c.value, 0), products.length);
  });
});
