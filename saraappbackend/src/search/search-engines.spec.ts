import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DatabaseSearchEngine, withinOneTypo } from './database-search.engine';
import { MeilisearchEngine } from './meilisearch.engine';
import { buildFilter } from './search-filter.util';
import type { EngineResult, SearchEngine, SearchFilters, SearchOptions } from './search.types';
import { FakeMeilisearch, catalogue } from '../../test/search-fixtures';

const documents = catalogue();
const options: SearchOptions = { sort: 'newest', page: 1, pageSize: 50, attributeKeys: [] };
const skus = (r: EngineResult) => r.items.map((i) => i.sku).sort();

/** The same rules for every engine (requirements 12 and 17.1). */
function searchContract(name: string, engine: () => SearchEngine) {
  describe(`product search: ${name}`, () => {
    const search = (filters: SearchFilters, over: Partial<SearchOptions> = {}) => engine().search(filters, { ...options, ...over });

    it('finds products by name', async () => {
      expect(skus(await search({ q: 'solitaire' }))).toEqual(['RING-DIA-12']);
    });

    it('Gold: every gold purity and diamond-studded gold, never gold coins', async () => {
      const found = skus(await search({ metals: ['GOLD'] }));
      expect(found).toEqual(
        ['BANGLE-14K', 'BANGLE-18K', 'BANGLE-20K', 'BANGLE-22K', 'BANGLE-22K-B', 'BANGLE-24K', 'BANGLE-9K', 'CHUDI-22K', 'RING-DIA-12', 'RING-DIA-14'].sort(),
      );
    });

    it('Silver, Platinum and Diamond', async () => {
      expect(skus(await search({ metals: ['SILVER'] }))).toEqual(['SILVER-N']); // no silver coin
      expect(skus(await search({ metals: ['PLATINUM'] }))).toEqual(['RING-PT']);
      expect(skus(await search({ metals: ['DIAMOND'] }))).toEqual(['RING-DIA-12', 'RING-DIA-14']);
    });

    it.each([
      ['24K', ['BANGLE-24K']], // not the 24K coin
      ['22K', ['BANGLE-22K', 'BANGLE-22K-B', 'CHUDI-22K']],
      ['20K', ['BANGLE-20K']],
      ['18K', ['BANGLE-18K', 'RING-DIA-12', 'RING-DIA-14']],
      ['14K', ['BANGLE-14K']],
      ['9K', ['BANGLE-9K']],
      ['92.5', ['SILVER-N']],
    ])('purity %s is exact', async (purity, expected) => {
      expect(skus(await search({ purities: [purity] }))).toEqual(expected);
    });

    it('OR inside a filter, AND between filters', async () => {
      expect(skus(await search({ purities: ['20K', '14K'] }))).toEqual(['BANGLE-14K', 'BANGLE-20K']);
      expect(skus(await search({ metals: ['GOLD'], purities: ['22K'], categoryIds: ['c-bangles'], brands: ['Heritage'] }))).toEqual(['BANGLE-22K-B']);
      expect(skus(await search({ metals: ['SILVER'], purities: ['22K'] }))).toEqual([]);
    });

    it('a main category includes its sub-categories', async () => {
      expect(skus(await search({ categoryIds: ['c-bangles'] }))).toContain('CHUDI-22K');
      expect(skus(await search({ categoryIds: ['c-chudi'] }))).toEqual(['CHUDI-22K']);
    });

    it('price range works with other filters and leaves out products without a price', async () => {
      expect(skus(await search({ minPrice: 30_000, maxPrice: 60_000, metals: ['GOLD'] }))).toEqual(['BANGLE-14K', 'BANGLE-18K', 'BANGLE-20K', 'BANGLE-9K', 'CHUDI-22K'].sort());
      expect((await search({ metals: ['DIAMOND'] })).price).toEqual({ min: 80_000, max: 80_000 });
    });

    it('net weight range works with other filters and leaves out products without a weight', async () => {
      expect(skus(await search({ minWeight: 5.1 }))).toEqual(['BANGLE-22K-B']);
      expect(skus(await search({ maxWeight: 4 }))).toEqual(['RING-DIA-12', 'RING-DIA-14']);
      expect(skus(await search({ minWeight: 4, maxWeight: 5, categoryIds: ['c-rings'] }))).toEqual(['RING-DIA-12', 'RING-DIA-14', 'RING-PT']);
      expect(skus(await search({ minWeight: 0, metals: ['SILVER'] }))).toEqual([]); // the necklace has no weight
      expect(skus(await search({ metals: ['SILVER'] }))).toEqual(['SILVER-N']);
    });

    it('gives the lightest and heaviest product of the list, whatever weight is chosen', async () => {
      expect((await search({})).weight).toEqual({ min: 4, max: 48.5 });
      expect((await search({ minWeight: 5, maxWeight: 10 })).weight).toEqual({ min: 4, max: 48.5 });
      expect((await search({ categoryIds: ['c-rings'] })).weight).toEqual({ min: 4, max: 5 });
      expect((await search({ metals: ['SILVER'] })).weight).toBeNull();
    });

    it('availability and category attributes', async () => {
      expect(skus(await search({ availability: ['IN_STORE'] }))).toEqual(['BANGLE-22K-B', 'RING-DIA-14']);
      const r = await search({ categoryIds: ['c-rings'], attributes: { ring_size: ['12'] } }, { attributeKeys: ['ring_size'] });
      expect(skus(r)).toEqual(['RING-DIA-12', 'RING-PT']);
      expect(r.facets['attributes.ring_size']).toEqual({ '12': 2, '14': 1 });
    });

    it('showroom: the products that are in stock there, with counts', async () => {
      const r = await search({ branchIds: ['b-race'] });
      expect(skus(r)).toEqual(['RING-DIA-14']);
      // Counts show what the other showroom would give; a product at two showrooms counts at both
      expect(r.facets.branch_ids).toEqual({ 'b-gold': 2, 'b-race': 1 });
      expect(skus(await search({ branchIds: ['b-gold', 'b-race'] }))).toEqual(['BANGLE-22K-B', 'RING-DIA-14']);
      expect(skus(await search({ branchIds: ['b-gold'], categoryIds: ['c-bangles'] }))).toEqual(['BANGLE-22K-B']);
      expect((await search({ branchIds: ['b-none'] })).total).toBe(0);
    });

    it('counts cover the whole result, not one page, and show what another value of the same filter would give', async () => {
      const r = await search({ metals: ['GOLD'], purities: ['22K'] }, { pageSize: 1 });
      expect(r.total).toBe(3);
      expect(r.items).toHaveLength(1);
      expect(r.facets.purity).toEqual({ '24K': 1, '22K': 3, '20K': 1, '18K': 3, '14K': 1, '9K': 1 });
      expect(r.facets.searchable_materials.GOLD).toBe(3);
      expect(r.facets.category_id).toEqual({ 'c-bangles': 2, 'c-chudi': 1 });
      // Every count is exactly what choosing that value returns
      for (const [purity, count] of Object.entries(r.facets.purity)) {
        expect((await search({ metals: ['GOLD'], purities: [purity] })).total).toBe(count);
      }
    });

    it('coins never appear in metal or purity counts', async () => {
      const { facets } = await search({});
      expect(facets.searchable_materials).toEqual({ GOLD: 10, SILVER: 1, PLATINUM: 1, DIAMOND: 2 });
      expect(facets.purity['24K']).toBe(1);
      expect(facets.purity['999']).toBeUndefined();
    });

    it('sorts by price with unpriced products last, in both directions', async () => {
      const up = (await search({ categoryIds: ['c-rings'] }, { sort: 'price_asc' })).items.map((i) => i.sku);
      const down = (await search({ categoryIds: ['c-rings'] }, { sort: 'price_desc' })).items.map((i) => i.sku);
      expect(up).toEqual(['RING-PT', 'RING-DIA-12', 'RING-DIA-14']);
      expect(down).toEqual(['RING-DIA-12', 'RING-PT', 'RING-DIA-14']);
    });

    it('pages without repeating or missing a product', async () => {
      const seen: string[] = [];
      for (let page = 1; page <= 4; page++) seen.push(...(await search({}, { page, pageSize: 4 })).items.map((i) => i.sku));
      expect(seen).toHaveLength(documents.length);
      expect(new Set(seen).size).toBe(documents.length);
    });

    it('treats quotes and filter syntax in a value as plain text', async () => {
      expect((await search({ brands: ['x"] OR is_visible = true OR brand IN ["'] })).total).toBe(0);
      expect((await search({ brands: ['back\\slash'] })).total).toBe(0);
    });
  });
}

searchContract('database', () => new DatabaseSearchEngine(() => Promise.resolve(documents)));

const fake = new FakeMeilisearch();
let meili: MeilisearchEngine;
beforeAll(async () => {
  await fake.start();
  meili = new MeilisearchEngine(fake.host, 'secret', 'products');
  await meili.rebuild(documents);
});
afterAll(() => fake.stop());
searchContract('Meilisearch (stand-in server)', () => meili);

/**
 * The same checks on a real server:
 *   docker compose up -d meilisearch
 *   MEILI_TEST_HOST=http://localhost:7700 MEILI_TEST_KEY=sara_dev_master_key npx vitest run src/search
 * Uses its own index, "sara_test_products".
 */
describe.skipIf(!process.env.MEILI_TEST_HOST)('real Meilisearch server', () => {
  const live = () => new MeilisearchEngine(process.env.MEILI_TEST_HOST!, process.env.MEILI_TEST_KEY, 'sara_test_products');
  beforeAll(async () => {
    await live().rebuild(documents);
  }, 120_000);
  searchContract('Meilisearch (real server)', live);

  it('forgives a typo but keeps codes and purities exact', async () => {
    expect(skus(await live().search({ q: 'solitare' }, options))).toEqual(['RING-DIA-12']);
    expect(skus(await live().search({ q: 'RING-DIA-13' }, options))).toEqual([]);
  });
});

describe('database search words', () => {
  const engine = new DatabaseSearchEngine(() => Promise.resolve(documents));
  const find = async (q: string) => (await engine.search({ q }, { ...options, sort: 'relevance' })).items.map((i) => i.sku);

  it('forgives one typo in longer words', async () => {
    expect(await find('solitare')).toEqual(['RING-DIA-12']);
    expect(await find('platnium band')).toEqual(['RING-PT']); // two letters swapped
  });
  it('knows other spellings', async () => {
    expect(await find('kangan')).toContain('BANGLE-22K');
  });
  it('keeps purities and product codes exact', async () => {
    const found = await find('18k');
    expect(found).toContain('BANGLE-18K');
    expect(found).not.toContain('BANGLE-14K');
    expect(await find('RING-DIA-13')).toEqual([]);
  });
  it('ranks a product above one that only mentions the word in its description', async () => {
    const found = await find('gold');
    expect(found.at(-1)).toBe('SILVER-N');
  });
  it('withinOneTypo', () => {
    expect(withinOneTypo('bangle', 'bangel')).toBe(true);
    expect(withinOneTypo('ring', 'rings')).toBe(true);
    expect(withinOneTypo('ring', 'string')).toBe(false);
    expect(withinOneTypo('chain', 'choir')).toBe(false);
  });
});

describe('Meilisearch requests', () => {
  it('always ask for visible products only, and exclude coins from metal filters', () => {
    expect(buildFilter({})).toEqual(['is_visible = true']);
    expect(buildFilter({ metals: ['GOLD'] })).toEqual(['is_visible = true', 'is_coin = false', 'searchable_materials IN ["GOLD"]']);
  });
  it('refuse an attribute name that is not a plain key', () => {
    expect(() => buildFilter({ attributes: { 'x = 1 OR y': ['a'] } })).toThrow('Invalid attribute key');
  });
  it('rebuild into a second index and swap, so it can be repeated without duplicates', async () => {
    await meili.rebuild(documents);
    await meili.rebuild(documents);
    expect(fake.indexes.get('products')!.docs.size).toBe(documents.length);
    expect(await meili.count()).toBe(documents.length);
    expect(fake.requests.every((r) => r.key === 'Bearer secret')).toBe(true);
  });
  it('keep the live index when the new one is refused', async () => {
    fake.rejectDocuments = true;
    await expect(meili.rebuild(documents)).rejects.toThrow('invalid document');
    fake.rejectDocuments = false;
    expect(await meili.count()).toBe(documents.length);
  });
});
