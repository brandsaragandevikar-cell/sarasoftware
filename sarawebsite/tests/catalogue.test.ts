import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { branchFacet, mergeCategoryFacet } from '../src/lib/catalog/facets.ts';
import { clearFilters, hasFilters, listingHref, parseListingQuery, toggleFilter } from '../src/lib/catalog/listing-query.ts';
import { CONSENT_VERSION, parseConsent, serializeConsent } from '../src/lib/consent-cookie.ts';
import { decodeSlug, productHref } from '../src/lib/utils/urls.ts';

describe('product links', () => {
  it('work for slugs with "&" and "/" (New Arrivals used to open "not found")', () => {
    assert.equal(productHref('bangles-GBG-8829&GBG-8830'), '/product/bangles-GBG-8829%26GBG-8830');
    assert.equal(productHref('dimond-ring-GDR/719'), '/product/dimond-ring-GDR%2F719');
    assert.equal(productHref('necklace-GDNK-80'), '/product/necklace-GDNK-80');
  });
  it('are decoded by the page, whether or not the browser encoded them', () => {
    for (const slug of ['bangles-GBG-8829&GBG-8830', 'dimond-ring-GDR/719', 'plain']) {
      assert.equal(decodeSlug(encodeURIComponent(slug)), slug);
      assert.equal(decodeSlug(slug), slug);
    }
    assert.equal(decodeSlug('100%'), '100%');
  });
});

describe('filters in the page address', () => {
  it('reads several values per filter and ignores unknown ones', () => {
    const q = parseListingQuery({ metal: 'Gold,brass', purity: '22K,18k,21k', attributes: ['ring_size:12', 'x y:1'], sort: 'cheapest', page: '-3', minPrice: '₹50,000', maxPrice: 'abc' });
    assert.deepEqual([q.metal, q.purity, q.attributes, q.sort, q.page, q.minPrice, q.maxPrice], [['gold'], ['22k', '18k'], ['ring_size:12'], undefined, 1, 50000, undefined]);
  });
  it('keeps old links working', () => {
    assert.equal(listingHref('/search', parseListingQuery({ metal: 'gold', purity: '92.5' })), '/search?metal=gold&purity=92.5');
  });
  it('survives a round trip', () => {
    const href = '/search?q=ring&metal=gold,diamond&purity=18k&brand=A%2C+B&brand=C&attributes=ring_size:12&attributes=ring_size:14&minPrice=1000&maxPrice=9000&sort=price_asc&page=3';
    const sp = new URLSearchParams(href.split('?')[1]);
    const raw = Object.fromEntries([...new Set(sp.keys())].map((k) => [k, sp.getAll(k)]));
    const out = new URLSearchParams(listingHref('/search', parseListingQuery(raw)).split('?')[1]);
    assert.deepEqual([...out].sort(), [...sp].sort());
  });
  it('a changed filter keeps the others and the sorting, and starts at page 1', () => {
    const q = parseListingQuery({ metal: 'gold', sort: 'price_asc', page: '4' });
    assert.equal(listingHref('/search', toggleFilter(q, 'purity', '22k')), '/search?metal=gold&purity=22k&sort=price_asc');
    assert.equal(listingHref('/search', toggleFilter(q, 'metal', 'Gold')), '/search?sort=price_asc');
  });
  it('keeps the chosen branch with the other filters', () => {
    const q = parseListingQuery({ branch: 'DAN,sil,<x>', metal: 'gold' });
    assert.deepEqual(q.branch, ['dan', 'sil']);
    assert.equal(hasFilters(parseListingQuery({ branch: 'dan' })), true);
    assert.equal(listingHref('/search', q), '/search?metal=gold&branch=dan,sil');
    assert.equal(listingHref('/search', toggleFilter(q, 'branch', 'dan')), '/search?metal=gold&branch=sil');
    assert.equal(listingHref('/search', clearFilters(q)), '/search');
  });
  it('clear all keeps the search words', () => {
    const q = parseListingQuery({ q: 'ring', metal: 'gold', minPrice: '5' });
    assert.equal(hasFilters(q), true);
    assert.equal(listingHref('/search', clearFilters(q)), '/search?q=ring');
    assert.equal(hasFilters(clearFilters(q)), false);
  });
  it('ignores price limits and price sorting when the site does not publish prices', () => {
    const q = parseListingQuery({ q: 'ring', minPrice: '5', maxPrice: '9', sort: 'price_asc' }, false);
    assert.deepEqual([q.q, q.minPrice, q.maxPrice, q.sort], ['ring', undefined, undefined, undefined]);
  });

  it('turns a reversed price range around', () => {
    const q = parseListingQuery({ minPrice: '900', maxPrice: '100' });
    assert.deepEqual([q.minPrice, q.maxPrice], [100, 900]);
  });
});

it('merged categories are one filter value with one count', () => {
  const [facet] = mergeCategoryFacet([
    { key: 'category', label: 'Category', values: [{ value: 'murti', label: 'Murtis', count: 2 }, { value: 'frames', label: 'Frames', count: 3 }, { value: 'rings', label: 'Rings', count: 1 }] },
  ]);
  assert.deepEqual(facet.values, [{ value: 'murtis-frames', label: 'Murtis & Frames', count: 5 }, { value: 'rings', label: 'Rings', count: 1 }]);
});

describe('branch filter', () => {
  const counts = [
    { value: 'DAN', label: 'SARA Gandevikar Jewellers - Gold Section', count: 279 },
    { value: 'MAIN', label: 'SARA GANDEVIKAR JEWELLERS - Gold Section Main', count: 4 },
    { value: 'SIL', label: 'SARA GANDEVIKAR JEWELLERS - SILVER SECTION', count: 32 },
  ];
  it('has short names and leaves out the staff-only branch', () => {
    assert.deepEqual(branchFacet(counts), {
      key: 'branch',
      label: 'Branch',
      values: [
        { value: 'dan', label: 'Gold Section', count: 279 },
        { value: 'sil', label: 'Silver Section', count: 32 },
      ],
    });
  });
  it('is not there when the server sends no branches', () => {
    assert.equal(branchFacet(undefined), null);
    assert.equal(branchFacet([]), null);
    assert.equal(branchFacet([counts[1]]), null);
  });
});

describe('cookie choice', () => {
  const choice = { performance: true, targeting: false, functional: true };
  it('is stored with its version and time', () => {
    const at = new Date('2026-12-18T10:00:00Z');
    const consent = parseConsent(`a=1; sara_consent=${serializeConsent(choice, at)}; b=2`);
    assert.deepEqual(consent, { ...choice, version: CONSENT_VERSION, decidedAt: at.toISOString() });
  });
  it('is asked again when missing, damaged or for an older policy', () => {
    assert.equal(parseConsent(''), null);
    assert.equal(parseConsent('sara_consent=%7Bbroken'), null);
    const old = encodeURIComponent(JSON.stringify({ ...choice, version: CONSENT_VERSION - 1, decidedAt: 'x' }));
    assert.equal(parseConsent(`sara_consent=${old}`), null);
  });
});
