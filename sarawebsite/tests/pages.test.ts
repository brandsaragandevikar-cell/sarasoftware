import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listingHref, parseListingQuery } from '../src/lib/catalog/listing-query.ts';
import { pageForm, shownCount } from '../src/lib/utils/pages.ts';

describe('pages of a list', () => {
  it('says which ones are shown and how many there are', () => {
    assert.equal(shownCount({ page: 1, limit: 12, total: 36 }, 'article'), 'Showing 1–12 of 36 articles');
    assert.equal(shownCount({ page: 15, limit: 24, total: 344 }, 'design'), 'Showing 337–344 of 344 designs');
    assert.equal(shownCount({ page: 9, limit: 12, total: 1200 }, 'article'), 'Showing 97–108 of 1,200 articles');
    assert.equal(shownCount({ page: 4, limit: 12, total: 37 }, 'article'), 'Showing 37 of 37 articles');
  });

  it('gives only the total when all of them are on one page', () => {
    assert.equal(shownCount({ page: 1, limit: 12, total: 5 }, 'article'), '5 articles');
    assert.equal(shownCount({ page: 1, limit: 24, total: 1 }, 'design'), '1 design');
  });

  it('gives only the total on a page after the last one', () => {
    assert.equal(shownCount({ page: 99, limit: 24, total: 344 }, 'design'), '344 designs');
  });

  it('keeps the chosen tag when a visitor types a page number', () => {
    assert.deepEqual(pageForm('/blog'), { action: '/blog', fields: [] });
    assert.deepEqual(pageForm('/blog?tag=gold+%26+silver'), { action: '/blog', fields: [['tag', 'gold & silver']] });
    assert.deepEqual(pageForm('/blog/category/festive'), { action: '/blog/category/festive', fields: [] });
  });

  it('keeps the search, the filters and the sorting of the jewellery, but not the old page', () => {
    const query = parseListingQuery({ q: 'ring', metal: 'gold,silver', attributes: ['ring_size:12', 'color:red, blue'], sort: 'name_asc', page: '3' });
    const { action, fields } = pageForm(listingHref('/search', { ...query, page: 1 }));
    assert.equal(action, '/search');
    assert.deepEqual(fields, [
      ['q', 'ring'],
      ['metal', 'gold,silver'],
      ['attributes', 'ring_size:12'],
      ['attributes', 'color:red, blue'],
      ['sort', 'name_asc'],
    ]);
  });
});
