import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_ATTEMPTS, SearchIndexService } from './search-index.service';
import { SearchService } from './search.service';
import { SearchProductsQueryDto } from './dto/search-query.dto';
import { SearchRateLimitGuard } from './search-rate-limit.guard';
import { FakeMeilisearch, product } from '../../test/search-fixtures';
import type { ProductForIndex } from './search.types';

type Entry = { id: bigint; product_id: string | null; attempts: number; last_error: string | null };

/** Products and the queue table, as far as the search services use them. */
function fakeDatabase(products: ProductForIndex[]) {
  const outbox: Entry[] = [];
  let next = 1n;
  return {
    products,
    outbox,
    queue: (product_id: string | null) => outbox.push({ id: next++, product_id, attempts: 0, last_error: null }),
    product: {
      findMany: vi.fn(({ where }: { where: { AND: Array<{ id?: { in: string[] } }> } }) => {
        const ids = where.AND[1].id?.in;
        return Promise.resolve(products.filter((p) => !ids || ids.includes(p.id)));
      }),
      count: vi.fn(() => Promise.resolve(products.length)),
    },
    category: { findMany: vi.fn(() => Promise.resolve([{ id: 'c-bangles', slug: 'bangles', name: 'Bangles', parent_id: null, attribute_schema: null }])) },
    collection: { findMany: vi.fn(() => Promise.resolve([])) },
    branch: { findMany: vi.fn(() => Promise.resolve([])) },
    websiteSettings: { findUnique: vi.fn(() => Promise.resolve(null)) },
    searchOutbox: {
      findMany: vi.fn(() => Promise.resolve(outbox.filter((e) => e.attempts < MAX_ATTEMPTS).slice(0, 500))),
      deleteMany: vi.fn(({ where }: { where: { id: { in: bigint[] } } }) => {
        for (const id of where.id.in) outbox.splice(outbox.findIndex((e) => e.id === id), 1);
        return Promise.resolve({ count: where.id.in.length });
      }),
      updateMany: vi.fn(({ where, data }: { where: { id?: { in: bigint[] } }; data: { attempts?: number | { increment: number }; last_error?: string } }) => {
        const hit = outbox.filter((e) => (where.id ? where.id.in.includes(e.id) : e.attempts >= MAX_ATTEMPTS));
        for (const e of hit) {
          if (data.last_error) e.last_error = data.last_error;
          if (typeof data.attempts === 'number') e.attempts = data.attempts;
          else if (data.attempts) e.attempts += data.attempts.increment;
        }
        return Promise.resolve({ count: hit.length });
      }),
      count: vi.fn(({ where }: { where: { attempts: { lt?: number } } }) =>
        Promise.resolve(outbox.filter((e) => (where.attempts.lt ? e.attempts < MAX_ATTEMPTS : e.attempts >= MAX_ATTEMPTS)).length)),
      findFirst: vi.fn(() => Promise.resolve(outbox.find((e) => e.last_error) ?? null)),
    },
  };
}

const pricing = { enrichProductsWithPricing: (p: unknown[]) => Promise.resolve(p) };
const gold = (sku: string) => product(sku, { metal: 'GOLD', karat: '22K', name: `Bangle ${sku}` });

describe('SearchIndexService', () => {
  const meili = new FakeMeilisearch();
  let db: ReturnType<typeof fakeDatabase>;
  let website: { refresh: ReturnType<typeof vi.fn> };
  let index: SearchIndexService;

  beforeEach(async () => {
    await meili.start();
    meili.indexes.clear();
    meili.down = meili.rejectDocuments = false;
    process.env.MEILISEARCH_HOST = meili.host;
    process.env.MEILISEARCH_API_KEY = 'admin-key';
    db = fakeDatabase([gold('A'), gold('B')]);
    website = { refresh: vi.fn(() => Promise.resolve()) };
    index = new SearchIndexService(db as never, pricing as never, website as never);
    await index.reindex();
  });
  afterEach(async () => {
    delete process.env.MEILISEARCH_HOST;
    delete process.env.MEILISEARCH_API_KEY;
    await meili.stop();
  });
  const indexed = () => [...meili.indexes.get('products')!.docs.keys()].sort();

  it('adds new products, removes hidden ones and refreshes the website', async () => {
    db.products.push(gold('C'));
    db.products.splice(0, 1); // A was unpublished or deleted
    ['C', 'A', 'C'].forEach(db.queue);
    expect(await index.processBatch()).toBe(3);
    expect(indexed()).toEqual(['B', 'C']);
    expect(db.outbox).toEqual([]);
    expect(website.refresh).toHaveBeenCalledWith(['products', 'categories', 'collections']);
  });

  it('a category or rate change refreshes every product', async () => {
    db.products[0].category = { ...db.products[0].category!, name: 'Kangan' };
    db.queue(null);
    await index.processBatch();
    expect(meili.indexes.get('products')!.docs.get('A')!.category_name).toBe('Kangan');
  });

  it('keeps changes while Meilisearch is down, without using up attempts, then catches up', async () => {
    db.products.push(gold('C'));
    db.queue('C');
    meili.down = true;
    await expect(index.processBatch()).rejects.toThrow();
    expect(db.outbox).toMatchObject([{ product_id: 'C', attempts: 0 }]);
    expect(db.outbox[0].last_error).toBeTruthy();
    meili.down = false;
    await index.processBatch();
    expect(indexed()).toEqual(['A', 'B', 'C']);
  });

  it('counts refused changes, sets them aside after 10 tries and can retry them', async () => {
    db.queue('A');
    meili.rejectDocuments = true;
    for (let i = 0; i < MAX_ATTEMPTS; i++) await expect(index.processBatch()).rejects.toThrow('invalid document');
    expect(await index.processBatch()).toBe(0); // set aside, no longer blocks the queue
    expect(await index.status()).toMatchObject({ engine: 'meilisearch', failed_changes: 1, pending_changes: 0 });
    meili.rejectDocuments = false;
    expect(await index.retryFailed()).toEqual({ queued: 1 });
    expect(await index.processBatch()).toBe(1);
    expect(db.outbox).toEqual([]);
  });

  it('search falls back to the database, and waits before trying Meilisearch again', async () => {
    const search = new SearchService(db as never, index);
    const query = Object.assign(new SearchProductsQueryDto(), { metal: ['GOLD'] });
    expect(await search.searchProducts(query)).toMatchObject({ engine: 'meilisearch', total: 2 });
    meili.down = true;
    expect(await search.searchProducts(query)).toMatchObject({ engine: 'database', total: 2 });
    const asked = meili.requests.length;
    expect(await search.searchProducts(query)).toMatchObject({ engine: 'database', total: 2 });
    expect(meili.requests.length).toBe(asked);
  });

  it('returns only card fields: no stock, cost or index internals', async () => {
    const search = new SearchService(db as never, index);
    const { items } = await search.searchProducts(new SearchProductsQueryDto());
    expect(Object.keys(items[0]).sort()).toEqual(
      ['availability', 'category', 'collection', 'created_at', 'gross_weight', 'id', 'images', 'is_featured', 'materials', 'metal', 'name', 'net_weight', 'price', 'purity', 'sku', 'slug', 'sold_out'].sort(),
    );
  });

  it('refuses unknown categories, attributes and a reversed price range', async () => {
    const search = new SearchService(db as never, index);
    const ask = (q: Partial<SearchProductsQueryDto>) => search.searchProducts(Object.assign(new SearchProductsQueryDto(), q));
    await expect(ask({ category: ['nope'] })).rejects.toThrow("Unknown category 'nope'");
    await expect(ask({ attributes: ['cost:1'] })).rejects.toThrow("Unknown attribute 'cost'");
    await expect(ask({ minPrice: 10, maxPrice: 5 })).rejects.toThrow('minPrice');
  });
});

describe('SearchRateLimitGuard', () => {
  const request = (headers: Record<string, string>) => ({ switchToHttp: () => ({ getRequest: () => ({ headers, ip: '1.1.1.1' }) }) }) as never;
  it('stops a visitor after 120 searches a minute, but not the website server', () => {
    process.env.WEBSITE_API_KEY = 'shared';
    const guard = new SearchRateLimitGuard();
    for (let i = 0; i < 120; i++) expect(guard.canActivate(request({}))).toBe(true);
    expect(() => guard.canActivate(request({}))).toThrow('Too many searches');
    expect(guard.canActivate(request({ 'x-website-key': 'shared' }))).toBe(true);
    expect(guard.canActivate(request({ 'x-forwarded-for': '2.2.2.2' }))).toBe(true);
    delete process.env.WEBSITE_API_KEY;
  });
});
