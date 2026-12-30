import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { allPages, filled } from '../src/lib/api/all-pages.ts';

/** A backend list of numbers: `total` of them, `size` on each page. */
const list = (total: number, size: number) => async (page: number) => ({
  items: Array.from({ length: total }, (_, i) => i).slice((page - 1) * size, page * size),
  totalPages: Math.ceil(total / size),
});

describe('reading a list of the backend to its end', () => {
  it('gets everything in its order, however long the list is', async () => {
    for (const total of [0, 1, 60, 61, 5_430]) {
      assert.deepEqual(await allPages(list(total, 60)), Array.from({ length: total }, (_, i) => i));
    }
  });

  it('asks for a few pages at a time only', async () => {
    const pages = list(2_000, 60);
    let open = 0;
    let most = 0;
    await allPages(async (page) => {
      most = Math.max(most, ++open);
      await new Promise((resolve) => setTimeout(resolve, 1));
      open--;
      return pages(page);
    });
    assert.ok(most > 1 && most <= 4, `${most} at the same time`);
  });

  it('asks once more for a page that fails', async () => {
    const pages = list(300, 60);
    let failed = false;
    const once = async (page: number) => {
      if (page === 3 && !failed) {
        failed = true;
        throw new Error('timeout');
      }
      return pages(page);
    };
    assert.equal((await allPages(once)).length, 300);
  });

  it('fails when a page stays away, instead of giving a list with a hole', async () => {
    const pages = list(300, 60);
    await assert.rejects(
      allPages(async (page) => (page === 3 ? Promise.reject(new Error('server is down')) : pages(page))),
      /server is down/,
    );
  });
});

describe('a list that always has something', () => {
  it('means that the backend did not answer when it is empty, except while the website is built', () => {
    assert.deepEqual(filled(['rings'], 'categories'), ['rings']);
    assert.throws(() => filled([], 'categories'), /no categories/);
    process.env.NEXT_PHASE = 'phase-production-build';
    try {
      assert.deepEqual(filled([], 'categories'), []);
    } finally {
      delete process.env.NEXT_PHASE;
    }
  });
});

describe('sitemap', () => {
  it('has no limit of its own for products and articles', () => {
    const code = readFileSync(new URL('../src/app/sitemap.ts', import.meta.url), 'utf8');
    assert.doesNotMatch(code, /page <= \d+/);
  });
});
