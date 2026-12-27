import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { blankRow, checkRows, copyRow, isBlank, labourAtTodaysRate, needsPhoto, previewBody, restoreRow, rowPayload, type BulkRow, type SharedSettings } from '../src/utils/bulkProducts.ts';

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

  it('sends the tag details that are filled in', () => {
    const sent = rowPayload(row({ huid: ' HN143I ', tag_date: '2026-04-05', vch_no: ' 1204 ', center: 'MAIN', pcs: '2', cost_mrp: '125000', mrp: ' ' }), shared);
    assert.deepEqual(sent.tag_details, { huid: 'HN143I', item: 'RING', tag_date: '2026-04-05', vch_no: '1204', center: 'MAIN', pcs: '2', cost_mrp: '125000' });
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
    for (const typed of [{ short_description: 'x' }, { keywords: 'x' }, { brand: 'x' }, { recommended_product_ids: ['p1'] }, { is_featured: true }, { system_images: [photo] }, { vch_no: '1204' }, { pcs: '1' }, { mrp: '5000' }]) {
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

describe('labour', () => {
  it('a Per gram row sends a MAKING line with its rupees per gram', () => {
    const lines = rowPayload(row({ labour_type: 'PER_GRAM', labour_per_gram: '450' }), shared).components;
    assert.deepEqual(lines.map((c) => [c.component_type, c.per_gram_charge]), [['METAL', undefined], ['MAKING', 450]]);
  });

  it('labour 0 sends no labour: a making line of zeros, so the Pricing Rules add nothing', () => {
    const lines = rowPayload(row({ labour_percent: '0' }), shared).components;
    assert.deepEqual(lines.map((c) => [c.component_type, c.percentage_charge, c.fixed_charge]), [['METAL', 0, undefined], ['MAKING', 0, 0]]);
  });

  it('asks for the rupees per gram of a Per gram row', () => {
    const r = row({ labour_type: 'PER_GRAM' });
    assert.deepEqual(checkRows([r])[r.key], ['Enter the labour in rupees per gram']);
  });

  it('restoreRow opens a draft saved before Per gram existed', () => {
    const { labour_per_gram: _g, ...old } = row({ sku: 'OLD-2' });
    assert.equal(restoreRow(old).labour_per_gram, '');
  });

  it("labourAtTodaysRate gives today's labour in rupees, or in rupees per gram", () => {
    const r = row({ gross: '10', labour_percent: '12' });
    assert.equal(labourAtTodaysRate(r, 10000, 'FIXED'), '12000');
    assert.equal(labourAtTodaysRate(r, 10000, 'PER_GRAM'), '1200');
    assert.equal(labourAtTodaysRate(row({ gross: '10' }), 10000, 'FIXED'), '');
  });
});

describe('Fixed price rows', () => {
  const fixedRow = (extra: Partial<BulkRow> = {}) => row({ material: 'SILVER', purity: 'FIXED', gross: '', fixed_price: '1030', ...extra });

  it('a Fixed row without weight is priced and saved', () => {
    const body = previewBody(fixedRow(), shared);
    assert.ok(body, 'a Fixed row needs no weight to be priced');
    // As sent to the server (JSON drops the empty metadata)
    assert.deepEqual(JSON.parse(JSON.stringify(body.components)), [{ component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 0, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: 1030 }]);
    const sent = rowPayload(fixedRow(), shared);
    assert.deepEqual([sent.gross_weight, sent.net_weight, sent.components.length], [0, 0, 1]);
    assert.deepEqual(checkRows([fixedRow()]), {});
  });

  it('an old draft row gets an empty fixed price', () => {
    assert.equal(restoreRow({ sku: 'A' }).fixed_price, '');
  });

  it('a row with only a fixed price typed is not blank', () => {
    assert.equal(isBlank({ ...blankRow(), fixed_price: '1030' }), false);
  });
});

describe('tag details of System details', () => {
  it('a draft saved before they existed opens with empty boxes', () => {
    const old = JSON.parse(JSON.stringify(row({ huid: 'HN143I' }))) as Partial<BulkRow>;
    for (const key of ['vch_no', 'vch_date', 'center', 'pcs', 'labour_rate', 'oth_gold_wt', 'di_pcs', 'di_wt', 'di_amt', 'cost_mrp', 'mrp'] as const) delete old[key];
    const opened = restoreRow(old);
    assert.deepEqual([opened.huid, opened.vch_no, opened.pcs, opened.mrp], ['HN143I', '', '', '']);
    assert.equal(rowPayload(opened, shared).sku, 'A-1');
  });

  it('a new row does not take the voucher of the row above', () => {
    const next = blankRow(row({ counter: 'DBG-1', tag_date: '2026-04-05', vch_no: '1204', pcs: '2' }));
    assert.deepEqual([next.counter, next.tag_date, next.vch_no, next.pcs], ['DBG-1', '2026-04-05', '', '']);
  });

  it('names a number box that holds something else', () => {
    const wrong = row({ pcs: '-1' });
    assert.deepEqual(checkRows([wrong])[wrong.key], ['Pcs must be a number']);
  });
});
