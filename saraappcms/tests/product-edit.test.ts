import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { editPayload, editPreviewBody, editProblems, rowFromProduct, type ApiProduct } from '../src/utils/productEdit.ts';

const product = (extra: Partial<ApiProduct> = {}): ApiProduct => ({
  id: 'p1',
  sku: 'GBG-8829&GBG-8830',
  name: 'Bangles',
  short_description: 'Elegant bangles',
  category_id: 'bangles',
  collection_id: null,
  status: 'DRAFT',
  is_featured: false,
  on_website_app: true,
  sold_out_display: 'SHOW_UNAVAILABLE',
  product_type: 'JEWELLERY',
  brand: null,
  keywords: ['temple', 'kangan'],
  attributes: { ring_size: '12' },
  branches: [{ branch_id: 'b1' }, { branch_id: 'b2' }],
  gross_weight: 5.5,
  net_weight: 4.8,
  metadata: { HUID: 'Q717JL', Item: 'BANGLES', Size: 0, 'Cntr Name': 'DBG-1', 'Gross Wt': 5.5 },
  components: [
    { id: 'c1', component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', rate_source: 'GOLD_22K', labour_type: 'PERCENT', percentage_charge: 12 },
    { id: 'c2', component_type: 'STONE', weight: 0.7, weight_unit: 'GM', fixed_charge: 5000, labour_type: 'FIXED', metadata: { label: 'SPRING', less: true, n: 1 } },
  ],
  system_photos: ['/uploads/s1.jpg', '/uploads/s2.jpg'],
  images: [
    { image_url: '/uploads/w2.jpg', is_primary: false, sort_order: 1 },
    { image_url: '/uploads/w1.jpg', is_primary: true, sort_order: 0 },
  ],
  recommendations: [{ recommended_product_id: 'p7' }, { recommended_product: { id: 'p9' } }],
  ...extra,
});

describe('rowFromProduct', () => {
  it('fills every box from the saved product', () => {
    const { row, unfit, priced } = rowFromProduct(product());
    assert.deepEqual([unfit, priced], [null, true]);
    assert.deepEqual(
      [row.sku, row.name, row.huid, row.item, row.size, row.counter, row.material, row.purity, row.gross, row.labour_type, row.labour_percent],
      ['GBG-8829&GBG-8830', 'Bangles', 'Q717JL', 'BANGLES', '0', 'DBG-1', 'GOLD', '22K', '5.5', 'PERCENT', '12'],
    );
    assert.deepEqual(row.subItems.map((s) => [s.type, s.name, s.weight, s.amount, s.less]), [['STONE', 'SPRING', '0.7', '5000', true]]);
    assert.deepEqual(
      [row.category_id, row.collection_id, row.status, row.on_website_app, row.sold_out_display, row.product_type, row.brand, row.keywords, row.short_description],
      ['bangles', null, 'DRAFT', true, 'SHOW_UNAVAILABLE', 'JEWELLERY', '', 'temple, kangan', 'Elegant bangles'],
    );
    assert.deepEqual(row.branch_ids, ['b1', 'b2']);
    assert.deepEqual(row.recommended_product_ids, ['p7', 'p9']);
    assert.deepEqual(row.system_images, [{ image_url: '/uploads/s1.jpg', is_primary: true }, { image_url: '/uploads/s2.jpg', is_primary: false }]);
    assert.deepEqual(row.images, [{ image_url: '/uploads/w1.jpg', is_primary: true }, { image_url: '/uploads/w2.jpg', is_primary: false }]);
  });

  it('fills the weights known from the ERP when the product has none of its own', () => {
    const { row } = rowFromProduct(product({ components: [], gross_weight: null, net_weight: null, facts: { materials: ['GOLD'], purity: '22K', gross_weight: 5.5, net_weight: 4.8 } }));
    assert.deepEqual([row.gross, row.subItems.map((s) => [s.name, s.weight])], ['5.5', [['LESS WT', '0.7']]]);
  });

  it('says when nothing is priced yet', () => {
    assert.equal(rowFromProduct(product({ components: [] })).priced, false);
  });
});

describe('editPayload', () => {
  it('without a row change sends no price details, weights or unchanged tag details', () => {
    const { row } = rowFromProduct(product());
    const sent = editPayload({ ...row, short_description: 'New text' }, row, { writePrice: false, attributes: { ring_size: '12' } });
    for (const key of ['components', 'gross_weight', 'net_weight', 'tag_details']) assert.equal(key in sent, false, key);
    assert.equal(sent.short_description, 'New text');
    assert.deepEqual(sent.branch_ids, ['b1', 'b2']);
    assert.deepEqual(sent.images, [
      { image_url: '/uploads/w1.jpg', is_primary: true, sort_order: 0 },
      { image_url: '/uploads/w2.jpg', is_primary: false, sort_order: 1 },
    ]);
    assert.deepEqual(sent.system_photos, ['/uploads/s1.jpg', '/uploads/s2.jpg']);
    assert.deepEqual(sent.attributes, { ring_size: '12' });
  });

  it('after a row change sends gross, net and components, and only the tag details that changed', () => {
    const { row } = rowFromProduct(product());
    const sent = editPayload({ ...row, gross: '6', huid: ' NEW1 ' }, row, { writePrice: true, attributes: {} });
    assert.equal(sent.gross_weight, 6);
    assert.equal(sent.net_weight, 5.3);
    assert.deepEqual((sent.components as Array<{ component_type: string }>).map((c) => c.component_type), ['METAL', 'STONE']);
    assert.deepEqual(sent.tag_details, { huid: 'NEW1' });
  });

  it('sends only the tag details of System details that were changed; an emptied one as empty text', () => {
    const { row } = rowFromProduct(product({ metadata: { Item: 'BANGLES', 'Vch No': 1204, Pcs: '2', MRP: '1,50,000', 'Di. Wt': '3.99', 'Labour Rate': 850 } }));
    assert.deepEqual([row.vch_no, row.pcs, row.mrp, row.di_wt, row.labour_rate], ['1204', '2', '150000', '3.99', '850']);
    const sent = editPayload({ ...row, center: 'MAIN', pcs: '', di_wt: '4.1' }, row, { writePrice: false, attributes: {} });
    assert.deepEqual(sent.tag_details, { center: 'MAIN', pcs: '', di_wt: '4.1' });
    assert.equal('components' in sent, false);
  });

  it('empties brand, category and description with null', () => {
    const { row } = rowFromProduct(product({ brand: 'SARA' }));
    const sent = editPayload({ ...row, brand: ' ', category_id: null, short_description: '' }, row, { writePrice: false, attributes: { ring_size: ' ' } });
    assert.deepEqual([sent.brand, sent.category_id, sent.short_description, sent.collection_id, sent.sold_out_display], [null, null, null, null, 'SHOW_UNAVAILABLE']);
    assert.deepEqual(sent.attributes, {});
  });
});

describe('editProblems', () => {
  it('checks the price only when it will be written', () => {
    const { row } = rowFromProduct(product());
    const broken = { ...row, purity: '' };
    assert.deepEqual(editProblems(broken, { checkPrice: false, featuredElsewhere: 0 }), []);
    assert.deepEqual(editProblems(broken, { checkPrice: true, featuredElsewhere: 0 }), ['Purity is missing']);
    assert.deepEqual(editProblems({ ...row, sku: ' ', name: '', item: '' }, { checkPrice: false, featuredElsewhere: 0 }), ['Tag No is missing', 'Name on website is missing']);
  });

  it('counts the homepage without this product', () => {
    const { row } = rowFromProduct(product({ is_featured: true }));
    assert.deepEqual(editProblems(row, { checkPrice: false, featuredElsewhere: 5 }), []);
    assert.match(editProblems(row, { checkPrice: false, featuredElsewhere: 6 })[0], /homepage/);
  });
});

describe('editPreviewBody', () => {
  it('prices the saved price details while the row is unchanged', () => {
    const p = product({ components: [{ id: 'x', product_id: 'p1', component_type: 'MAKING_CHARGE', fixed_charge: 500, percentage_charge: null } as never, ...product().components!] });
    const { row } = rowFromProduct(product());
    const body = editPreviewBody(p, row, false)!;
    assert.deepEqual([body.product_id, body.category_id, body.branch_id, body.net_weight], ['p1', 'bangles', 'b1', 4.8]);
    assert.deepEqual(body.components[0], { component_type: 'MAKING', fixed_charge: 500 });
    assert.equal('id' in body.components[1], false);
  });

  it('prices the row after a change', () => {
    const { row } = rowFromProduct(product());
    const body = editPreviewBody(product(), { ...row, gross: '6' }, true)!;
    assert.equal(body.net_weight, 5.3);
    assert.equal(body.components[0].weight, 5.3);
  });

  it('has no price for a product without saved price details until the row is used', () => {
    const p = product({ components: [] });
    assert.equal(editPreviewBody(p, rowFromProduct(p).row, false), null);
  });
});

describe('Fixed price on Edit Product', () => {
  it('a Fixed row without weight is priced with its price line', () => {
    const { row } = rowFromProduct(product());
    const body = editPreviewBody(product(), { ...row, material: 'SILVER', purity: 'FIXED', gross: '', subItems: [], fixed_price: '1030' }, true);
    assert.ok(body, 'a Fixed row needs no weight to be priced');
    assert.equal(body.components[0].fixed_charge, 1030);
  });
});
