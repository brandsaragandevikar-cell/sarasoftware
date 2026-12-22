import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blankRow, checkRows, copyRow, isBlank, needsPhoto, restoreRow, rowPayload, type BulkRow, type SharedSettings } from '../src/utils/bulkProducts.ts';

const shared: SharedSettings = {
  category_id: 'cat',
  collection_id: 'col',
  status: 'ACTIVE',
  on_website_app: true,
  branch_ids: ['b1'],
  product_type: 'COIN',
  brand: 'SARA',
  sold_out_display: 'HIDE',
};
const row = (extra: Partial<BulkRow> = {}): BulkRow => ({ ...blankRow(), sku: 'A-1', item: 'RING', gross: '5', ...extra });

const photo = { image_url: '/uploads/products/a.jpg', is_primary: true };

describe('rowPayload', () => {
  it('uses the settings for all rows when the row has none of its own', () => {
    const sent = rowPayload(row(), shared);
    assert.deepEqual([sent.product_type, sent.brand, sent.sold_out_display, sent.collection_id], ['COIN', 'SARA', 'HIDE', 'col']);
  });

  it("uses the row's own type, brand, sold-out rule and collection instead", () => {
    const sent = rowPayload(row({ product_type: 'JEWELLERY', brand: ' Kalaa ', sold_out_display: '', collection_id: 'own' }), shared);
    assert.deepEqual([sent.product_type, sent.brand, sent.sold_out_display, sent.collection_id], ['JEWELLERY', 'Kalaa', null, 'own']);
  });

  it('sends the description, keywords, recommended products and homepage choice', () => {
    const sent = rowPayload(row({ short_description: ' Fine ring ', keywords: 'temple, kangan,, ', recommended_product_ids: ['p1', 'p2'], is_featured: true }), shared);
    assert.equal(sent.short_description, 'Fine ring');
    assert.deepEqual(sent.keywords, ['temple', 'kangan']);
    assert.deepEqual(sent.recommended_product_ids, ['p1', 'p2']);
    assert.equal(sent.is_featured, true);
  });

  it('sends the photos for the system apart from the photos for the website', () => {
    const sent = rowPayload(
      row({
        system_images: [{ image_url: '/uploads/back.jpg', is_primary: false }, { image_url: '/uploads/tag.jpg', is_primary: true }],
        images: [{ image_url: '/uploads/web-1.jpg', is_primary: false }, { image_url: '/uploads/web-2.jpg', is_primary: true }],
      }),
      shared,
    );
    assert.deepEqual(sent.system_photos, ['/uploads/tag.jpg', '/uploads/back.jpg']);
    assert.deepEqual(sent.images, [
      { image_url: '/uploads/web-1.jpg', is_primary: false, sort_order: 0 },
      { image_url: '/uploads/web-2.jpg', is_primary: true, sort_order: 1 },
    ]);
  });

  it('leaves out a brand and a description that nobody typed', () => {
    const sent = rowPayload(row(), { ...shared, brand: ' ' });
    assert.equal(sent.brand, undefined);
    assert.equal(sent.short_description, undefined);
  });
});

describe('isBlank', () => {
  it('keeps a row that has only one of the new details, so nothing typed is lost', () => {
    assert.equal(isBlank(blankRow()), true);
    for (const typed of [{ short_description: 'x' }, { keywords: 'x' }, { brand: 'x' }, { recommended_product_ids: ['p1'] }, { is_featured: true }, { system_images: [photo] }]) {
      assert.equal(isBlank({ ...blankRow(), ...typed }), false, JSON.stringify(typed));
    }
  });
});

describe('copyRow', () => {
  it('copies the new details, but not the homepage choice', () => {
    const copy = copyRow(row({ brand: 'Kalaa', keywords: 'temple', is_featured: true }));
    assert.deepEqual([copy.brand, copy.keywords, copy.is_featured], ['Kalaa', 'temple', false]);
  });

  it('copies no photo: each piece has its own', () => {
    const copy = copyRow(row({ images: [photo], system_images: [photo] }));
    assert.deepEqual([copy.images, copy.system_images], [[], []]);
  });
});

describe('restoreRow', () => {
  it('opens a draft that was saved before these details existed', () => {
    const { keywords: _k, brand: _b, short_description: _s, recommended_product_ids: _r, is_featured: _f, product_type: _p, sold_out_display: _o, collection_id: _c, system_images: _i, ...old } = row({ sku: 'OLD-1' });
    const restored = restoreRow(old);
    assert.equal(restored.sku, 'OLD-1');
    assert.deepEqual(rowPayload(restored, shared).keywords, []);
    assert.deepEqual(rowPayload(restored, shared).system_photos, []);
    assert.equal(isBlank(restored), false);
  });
});

describe('checkRows', () => {
  it('allows 6 products on the homepage, counting the ones that are there already', () => {
    const rows = [row({ sku: 'A', is_featured: true }), row({ sku: 'B', is_featured: true }), row({ sku: 'C' })];
    assert.deepEqual(checkRows(rows, 4), {});
    const found = checkRows(rows, 5);
    assert.deepEqual(Object.keys(found), [rows[1].key]);
    assert.match(found[rows[1].key][0], /homepage/i);
  });

  it('names the row with too many or too long search keywords', () => {
    const many = row({ sku: 'A', keywords: Array.from({ length: 31 }, (_, i) => `k${i}`).join(',') });
    const long = row({ sku: 'B', keywords: 'x'.repeat(61) });
    assert.deepEqual(Object.keys(checkRows([many, long, row({ sku: 'C', keywords: 'temple, kangan' })])), [many.key, long.key]);
  });
});

describe('needsPhoto', () => {
  it('is true for a row meant for the website that has no website photo', () => {
    assert.equal(needsPhoto(row(), shared), true);
    assert.equal(needsPhoto(row({ images: [photo] }), shared), false);
    assert.equal(needsPhoto(row({ system_images: [photo] }), shared), true, 'a photo for the system does not count');
    assert.equal(needsPhoto(row({ on_website_app: false }), shared), false);
    assert.equal(needsPhoto(row(), { ...shared, on_website_app: false }), false);
  });
});
