import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { legacyLink, moreLinks, quickLinks } from '../src/components/layout/nav.ts';
import { schemeLinks } from '../src/config/schemes.ts';
import { metalWithPurity, purityLabel } from '../src/lib/utils/purity.ts';

describe('navigation links', () => {
  it('lists the top bar links in order, without About Us', () => {
    assert.deepEqual(quickLinks.map((l) => l.name), ['Blog', 'Our Stores', 'Contact Us', 'FAQs', 'Gold Rate']);
  });
  it('names the about page Our Legacy and does not repeat it in the phone menu', () => {
    assert.deepEqual(legacyLink, { name: 'Our Legacy', href: '/about' });
    assert.ok(!moreLinks.some((l) => l.href === '/about'));
  });
  it('uses the short scheme name', () => {
    assert.equal(schemeLinks[0].name, 'Sara Suvarna Samruddhi');
  });
});

describe('silver names', () => {
  it('shows Bar and Ornaments instead of numbers', () => {
    assert.equal(purityLabel('999', 'Silver'), 'Bar');
    assert.equal(purityLabel('92.5', 'Silver'), 'Ornaments');
    assert.equal(metalWithPurity('Silver', '92.5'), 'Silver Ornaments');
    assert.equal(metalWithPurity('Silver', '999'), 'Silver Bar');
  });
  it('leaves other metals as they were', () => {
    assert.equal(metalWithPurity('Gold', '22K'), '22K Gold');
    assert.equal(metalWithPurity('Gold', '999'), '999 Gold');
    assert.equal(metalWithPurity('Silver', undefined), 'Silver');
    assert.equal(metalWithPurity(undefined, undefined), '');
    assert.equal(purityLabel(undefined, 'Silver'), undefined);
  });
});
