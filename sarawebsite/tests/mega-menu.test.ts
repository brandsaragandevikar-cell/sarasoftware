import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canonicalCategory, findMergedCategory, mergeCategories, mergedCategoryRedirects } from '../src/lib/catalog/merged-categories.ts';
import { buildMegaMenu, buildMobileMenu } from '../src/components/layout/mega-menu-groups.ts';

type Cat = Parameters<typeof mergeCategories>[0][number];
const cat = (slug: string, extra: Partial<Cat> = {}): Cat => ({ id: `id-${slug}`, slug, name: slug, ...extra });

describe('merged categories', () => {
  it('shows Murtis and Frames as one category holding both ids', () => {
    const out = mergeCategories([cat('bandi'), cat('frames', { productCount: 2 }), cat('murti', { productCount: 3 })]);
    assert.deepEqual(out.map((c) => c.slug), ['bandi', 'murtis-frames']);
    assert.equal(out[1].name, 'Murtis & Frames');
    assert.deepEqual(out[1].sourceIds, ['id-murti', 'id-frames']);
    assert.equal(out[1].productCount, 5);
  });

  it('keeps products of the misspelt Manglasutra category reachable from Mangalsutras', () => {
    const out = mergeCategories([cat('mangalsutra'), cat('manglasutra')]);
    assert.deepEqual(out.map((c) => c.slug), ['mangalsutra']);
    assert.deepEqual(out[0].sourceIds, ['id-mangalsutra', 'id-manglasutra']);
  });

  it('still works when only one of the two is active, and moves sub-categories to the merged parent', () => {
    const out = mergeCategories([cat('frames'), cat('wooden', { parentId: 'id-frames' })]);
    assert.deepEqual(out[0].sourceIds, ['id-frames']);
    assert.equal(out[1].parentId, out[0].id);
    assert.deepEqual(mergeCategories([]), []);
  });

  it('points old category links to the merged page', () => {
    assert.deepEqual(canonicalCategory({ name: 'Frames', slug: 'frames' }), { name: 'Murtis & Frames', slug: 'murtis-frames' });
    assert.deepEqual(canonicalCategory({ name: 'Rings', slug: 'rings' }), { name: 'Rings', slug: 'rings' });
    assert.equal(findMergedCategory('manglasutra')?.slug, 'mangalsutra');
    assert.deepEqual(
      mergedCategoryRedirects().map((r) => [r.source, r.destination]),
      [
        ['/category/murti', '/category/murtis-frames'],
        ['/category/frames', '/category/murtis-frames'],
        ['/category/manglasutra', '/category/mangalsutra'],
      ],
    );
  });
});

describe('mega menu groups', () => {
  const slugsOf = (title: string, input: string[]) =>
    buildMegaMenu(input.map((s) => cat(s))).flat().find((g) => g.title === title)?.items.map((i) => i.slug);

  it('has 4 columns with 2 groups each when every group has categories', () => {
    const columns = buildMegaMenu(['bangles', 'rings', 'necklace', 'mangalsutra', 'earrings', 'thushi', 'chain', 'watch'].map((s) => cat(s)));
    assert.deepEqual(columns.map((c) => c.map((g) => g.title)), [
      ['Bangles & Bracelets', 'Rings & More'],
      ['Necklace Collection', 'Mangalsutra'],
      ['Earrings & Sets', 'Traditional'],
      ['Other Jewellery', 'Spiritual & Essentials'],
    ]);
  });

  it('keeps the design order and leaves out categories the CMS does not have', () => {
    assert.deepEqual(slugsOf('Bangles & Bracelets', ['kada', 'bracelets', 'bangles']), ['bangles', 'bracelets', 'kada']);
  });

  it('puts Bandi and unknown new categories in Other Jewellery, and skips the hidden ones', () => {
    assert.deepEqual(slugsOf('Other Jewellery', ['new-thing', 'bandi', 'chain', '925-silver-jodvi', 'coins-bullion']), ['chain', 'bandi', 'new-thing']);
  });

  it('accepts singular and plural slugs', () => {
    assert.deepEqual(slugsOf('Earrings & Sets', ['jhumka', 'earring']), ['earring', 'jhumka']);
  });

  it('lists the groups on mobile row by row, without the hidden categories', () => {
    const slugs = ['925-silver-jodvi', 'coins-bullion', 'bangles', 'rings', 'necklace', 'mangalsutra', 'earrings', 'thushi', 'chain', 'watch'];
    const groups = buildMobileMenu(slugs.map((s) => cat(s)));
    assert.deepEqual(groups.map((g) => g.title), [
      'Bangles & Bracelets', 'Necklace Collection', 'Earrings & Sets', 'Other Jewellery',
      'Rings & More', 'Mangalsutra', 'Traditional', 'Spiritual & Essentials',
    ]);
    assert.ok(!groups.flatMap((g) => g.items).some((i) => ['925-silver-jodvi', 'coins-bullion'].includes(i.slug)));
    assert.deepEqual(buildMobileMenu([cat('rings'), cat('earrings')]).map((g) => g.title), ['Earrings & Sets', 'Rings & More']);
    assert.deepEqual(buildMobileMenu([]), []);
  });

  it('drops groups without categories', () => {
    assert.deepEqual(buildMegaMenu([]).flat(), []);
  });
});
