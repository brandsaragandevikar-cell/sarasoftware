import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import { OLD_PRODUCTS, OLD_PRODUCT_NAMES } from '../src/config/old-products.ts';
import { OLD_CATEGORIES, OLD_CATEGORY_NAMES, OLD_INFORMATION, OLD_PAGES, OLD_ROUTES, oldNameRewrites } from '../src/config/old-website.ts';
import { mergedCategoryRedirects } from '../src/lib/catalog/merged-categories.ts';
import { oldShopAddress, sameCode } from '../src/lib/content/old-shop.ts';

const at = (address: string) => {
  const url = new URL(address, 'https://site.example');
  return oldShopAddress(url.pathname, url.searchParams);
};
const page = (to: string) => ({ to, known: true });

describe('old product addresses', () => {
  it('give the item code, and the category for a product that is not here', () => {
    const bangles = { to: '/category/bangles', code: 'GBG-5719&GBG-5720', known: true };
    for (const address of [
      '/index.php?route=product/product&product_id=3803',
      '/index.php?route=product/product&path=246_249&product_id=3803&limit=100',
      '/bangle?product_id=3803',
      '/22k-gold-bangles-5719-5720',
      '/bangle/22k-gold-bangles-5719-5720',
      '/BANGLE/22K-Gold-Bangles-5719-5720?limit=100',
    ])
      assert.deepEqual(at(address), bangles, address);
  });

  it('work for products of every kind', () => {
    assert.deepEqual(at('/index.php?route=product/product&product_id=5182'), { to: '/search', code: 'RAK-128', known: true });
    // The photo of this one has another number than its page
    assert.equal(at('/index.php?route=product/product&product_id=8193')?.code, 'NO-127');
    assert.equal(at('/mangalsutra-16/22k-mangalsutra-10351')?.to, '/category/mangalsutra');
    assert.deepEqual(at('/index.php?route=product/product&product_id=441'), page('/schemes/suvarna-samruddhi'));
  });

  it('that never existed lead somewhere useful, but not for ever', () => {
    assert.deepEqual(at('/index.php?route=product/product&product_id=99999999'), { to: '/search', known: false });
    assert.deepEqual(at('/index.php?route=product/product&product_id=abc'), { to: '/search', known: false });
    assert.deepEqual(at('/index.php?route=product/product'), { to: '/search', known: false });
    assert.deepEqual(at('/ring?product_id=99999999'), { to: '/category/rings', known: false });
    assert.deepEqual(at('/ring/some-ring'), { to: '/category/rings', known: false });
    assert.deepEqual(at('/22k-something'), { to: '/search', known: false });
    // Names that every JavaScript object has
    assert.deepEqual(at('/index.php?route=product/product&product_id=constructor'), { to: '/search', known: false });
    assert.deepEqual(at('/index.php?route=toString'), { to: '/', known: false });
  });

  it('are in the list once, with a code that the search accepts', () => {
    const items = Object.values(OLD_PRODUCTS).flatMap((list) => list.trim().split(/\s+/));
    const numbers = items.map((i) => i.slice(0, i.indexOf(':')));
    assert.equal(items.length, 2390);
    assert.equal(new Set(numbers).size, 2390);
    assert.equal(Object.keys(OLD_PRODUCT_NAMES).length, 59);
    for (const n of Object.values(OLD_PRODUCT_NAMES)) assert.ok(numbers.includes(n), n);
    for (const i of items) assert.match(i, /^\d+:([A-Z0-9][A-Z0-9&.-]{1,60})?$/);
    assert.equal(items.filter((i) => i.endsWith(':')).length, 1);
  });
});

describe('old category addresses', () => {
  it('lead to the category here, for gold, diamond, silver and Delica', () => {
    for (const [address, to] of [
      ['/bangle', '/category/bangles'],
      ['/PENDANT', '/category/pendant'],
      ['/pendant?page=3&limit=100', '/category/pendant'],
      ['/TIKA', '/category/maang-tikka'],
      ['/nath', '/category/nathni'],
      ['/set', '/category/mini-set'],
      ['/Delica/Delica_rings', '/category/rings'],
      ['/Delica_rings', '/category/rings'],
      ['/Delica/Delica%20Mini%20Set%20Earring', '/category/mini-set-earring'],
      ['/Delica/Delica-Pendant-Set', '/category/pendant-set'],
      ['/index.php?route=product/category&path=246_249', '/category/bangles'],
      ['/index.php?route=product/category&path=249', '/category/bangles'],
      ['/index.php?route=product/category&path=247_398&sort=p.price&order=ASC', '/category/nose-pin'],
      ['/index.php?route=product/category&path=246', '/search?metal=gold'],
      ['/diamond_collection', '/search?metal=diamond'],
      ['/index.php?route=product/category&path=362_397', '/search?metal=silver'],
      ['/index.php?route=product/category&path=393', '/search?metal=platinum'],
      ['/index.php?route=product/category&path=339', '/search'],
      ['/antique_collection', '/search'],
      ['/Delica', '/search'],
      ['/shop-all', '/search'],
    ])
      assert.deepEqual(at(address), page(to), address);
  });

  it('are complete: every category of the old menu and sitemap', () => {
    const numbers = `246 247 248 249 250 251 252 254 255 257 259 260 261 262 263 264 265 266 267 268 269 270 271 272 273 274 275 276 277 278 279
      281 282 283 284 286 287 288 289 290 291 292 293 294 295 296 297 298 299 300 301 302 303 304 305 306 308 309 314 315 316 317 318 319 320 321
      322 324 325 326 329 330 331 332 333 334 335 336 337 339 341 342 343 344 345 346 347 348 358 359 360 361 362 364 365 366 367 368 369 372 373
      375 376 377 378 379 380 381 383 384 386 387 388 389 390 391 392 393 394 395 396 397 398 399`.split(/\s+/);
    for (const n of numbers) assert.equal(at(`/index.php?route=product/category&path=${n}`)?.known, true, n);
    const all = Object.values(OLD_CATEGORIES).flat();
    assert.equal(new Set(all).size, all.length, 'a number stands twice');
    assert.deepEqual([...all].sort((a, b) => a - b).map(String), numbers);
    for (const n of Object.values(OLD_CATEGORY_NAMES)) assert.ok(all.includes(n), String(n));
  });

  it('that never existed lead to all jewellery, but not for ever', () => {
    for (const path of ['99999', '', 'abc', '246_']) assert.deepEqual(at(`/index.php?route=product/category&path=${path}`), { to: '/search', known: false }, path);
  });
});

describe('old information pages', () => {
  it('lead to the same page here', () => {
    for (const [address, to] of [
      ['/about_us', '/about'],
      ['/index.php?route=information/information&information_id=4', '/about'],
      ['/customer-support', '/contact'],
      ['/index.php?route=information/contact', '/contact'],
      ['/privacy', '/privacy-policy'],
      ['/index.php?route=information/information/agree&information_id=3', '/privacy-policy'],
      ['/index.php?route=information/information&information_id=5', '/terms'],
      ['/delivery', '/exchange-policy'],
      ['/cancellation_policy', '/exchange-policy'],
      ['/index.php?route=information/information&information_id=7', '/faq'],
      ['/suvarn-vruddhi-yojna', '/schemes/suvarna-vruddhi'],
      ['/index.php?route=common/home', '/'],
      ['/index.php', '/'],
      ['/index.php?route=account/wishlist', '/wishlist'],
      ['/index.php?route=extension/feed/google_sitemap', '/sitemap.xml'],
      ['/index.php?route=product/search', '/search'],
      ['/index.php?route=product/search&search=gold%20ring%20%26%20more&page=2', '/search?q=gold%20ring%20%26%20more'],
      ['/index.php?route=product/search&tag=ring', '/search?q=ring'],
    ])
      assert.deepEqual(at(address), page(to), address);
  });

  it('without a page here lead home, but not for ever', () => {
    for (const route of ['account/login', 'checkout/cart', 'product/compare', 'something/new']) assert.deepEqual(at(`/index.php?route=${route}`), { to: '/', known: false }, route);
    assert.deepEqual(at('/index.php?route=information/information&information_id=99'), { to: '/', known: false });
  });

  it('of the sample brands are gone', () => {
    assert.equal(at('/index.php?route=product/manufacturer/info&manufacturer_id=8'), null);
    assert.equal(at('/index.php?route=product/manufacturer'), null);
  });

  it('that are broken do not stop the website', () => {
    assert.deepEqual(oldShopAddress('/bangle/%E0%A4%A', new URLSearchParams()), { to: '/category/bangles', known: false });
  });
});

describe('targets', () => {
  const targets = [
    ...new Set([...Object.keys(OLD_PRODUCTS), ...Object.keys(OLD_CATEGORIES), ...Object.values(OLD_PAGES), ...Object.values(OLD_INFORMATION), ...Object.values(OLD_ROUTES)]),
  ];
  // Categories of the new website on 29 December 2026
  const categories = `accessories bajubandh bandi bangles bracelets broaches chain chudi-bangles copper-kadli earrings juda kada kanser lucky
    maang-tikka mangalsutra-pendant mangalsutra mini-set-earring mini-set murtis-frames nathni nazariya necklace-earring necklace necklace-set
    nose-pin payal pendant pendant-set pocha rings shangar thushi tikka watch`.split(/\s+/);
  const app = new URL('../src/app/', import.meta.url);
  const folders = readdirSync(app, { recursive: true, encoding: 'utf8' }).map((f) => `/${f.replaceAll('\\', '/')}`);

  it('are pages of this website', () => {
    for (const to of targets) {
      const path = to.split('?')[0];
      const category = /^\/category\/(.+)$/.exec(path)?.[1];
      if (category) assert.ok(categories.includes(category), to);
      else assert.ok(path === '/sitemap.xml' ? folders.includes('/sitemap.ts') : folders.includes(`${path === '/' ? '' : path}/page.tsx`), to);
    }
  });

  it('are not forwarded again', () => {
    const moved = mergedCategoryRedirects().map((r) => r.source);
    for (const to of targets) {
      assert.ok(!moved.includes(to), to);
      if (to !== '/') assert.ok(!oldNames().some((n) => n === to.slice(1).split(/[/?]/)[0]), to);
    }
  });

  it('never hide a page of this website behind an old name', () => {
    const pages = folders.filter((f) => /^\/[^/]+$/.test(f)).map((f) => f.slice(1).toLowerCase());
    for (const name of oldNames()) assert.ok(!pages.includes(name), name);
  });

  function oldNames() {
    return [...Object.keys(OLD_CATEGORY_NAMES), ...Object.keys(OLD_PAGES)];
  }
});

describe('the rule for next.config.ts', () => {
  const names = oldNameRewrites().map((r) => new RegExp(`^${r.source.replace(/^\/:name\((.*)\)\/:rest\*$/, '/($1)(/.*)?')}$`, 'i'));
  const caught = (path: string) => names.some((n) => n.test(path));

  it('catches old names with everything behind them, and nothing else', () => {
    for (const path of ['/bangle', '/BANGLE', '/bangle/22k-gold-bangles-5719-5720', '/Delica/Delica-Mini-Set', '/22k-Payal-PY-33', '/about_us', '/shop-all', '/mangalsutra-16', '/index.php'])
      assert.ok(caught(path), path);
    for (const path of ['/', '/bangles', '/terms', '/search', '/blogs/shopping', '/product/22k-lucky-GLK-9291', '/category/kada', '/rings', '/apple']) assert.ok(!caught(path), path);
  });
});

describe('item codes', () => {
  it('are the same with another separator, and only then', () => {
    for (const [a, b] of [['GP18-16', 'GP18/16'], ['GP18-16', 'gp18_16'], ['GBG-8829&GBG-8830', 'GBG-8829&GBG-8830'], ['GP-4654', 'GP- 4654 ']]) assert.ok(sameCode(a, b), `${a} ${b}`);
    for (const [a, b] of [['BD-6', 'BD-60'], ['BD-6', 'BD-16'], ['GP-1816', 'GP18-16'], ['GBG-8829', 'GBG-8829&GBG-8830'], ['JASUT-11.380', 'JASUT-11-380'], ['', ''], ['-', '/']])
      assert.ok(!sameCode(a, b), `${a} ${b}`);
  });
});
