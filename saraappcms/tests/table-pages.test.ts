import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PAGE_SIZES, blocksOf, pageFrom } from '../src/components/DataTable/pages.ts';

describe('rows on a page', () => {
  it('offers 500, 10,000 and 1,00,000 rows in every table', () => {
    assert.deepEqual(PAGE_SIZES, [10, 25, 50, 100, 500, 10_000, 100_000]);
  });
});

describe('typing a page number', () => {
  it('goes to the page that was typed', () => {
    assert.equal(pageFrom('27', 135), 27);
    assert.equal(pageFrom(' 1 ', 135), 1);
    assert.equal(pageFrom('1,346', 2000), 1346);
  });

  it('goes to the first or last page when the number is too small or too large', () => {
    assert.equal(pageFrom('0', 135), 1);
    assert.equal(pageFrom('999999', 135), 135);
  });

  it('goes nowhere when it is not a page number', () => {
    for (const text of ['', '  ', 'abc', '2.5', '-3', '1e3']) assert.equal(pageFrom(text, 135), null, text);
  });
});

describe('blocks of a long page', () => {
  it('holds every row once and in order', () => {
    const rows = Array.from({ length: 1346 }, (_, i) => i);
    const blocks = blocksOf(rows, 50);
    assert.equal(blocks.length, 27);
    assert.deepEqual(blocks.flat(), rows);
    assert.deepEqual(blocksOf([], 50), []);
  });
});
