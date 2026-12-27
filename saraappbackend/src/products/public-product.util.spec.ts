import { describe, expect, it } from 'vitest';
import { toPublicProduct } from './public-product.util';
import { rankSimilar } from './products.service';

describe('toPublicProduct', () => {
  const safe = toPublicProduct({
    id: 'p1',
    name: 'Bangles',
    system_photos: ['/uploads/products/counter.jpg'],
    metadata: { Item: 'BANGLES', 'Cntr Name': 'DBG-1', 'Gross Wt': '60.37', 'Net Wt': '52.63', 'Labour Rate': 27180, 'Labour Amt': 112428, 'Oth. Amt': 18900, 'Tag No': 'T1', HUID: 'Q717JL', 'To Day Tot. Sales Amt': '1' },
    jewelleryPieces: [{ id: 'pc', material: 'GOLD', purity: '22K', purchase_inward_id: 'v1', is_blocked_for_dispatch: true, design_code: 'D' }],
  });

  it('never exposes labour charges, vouchers or other internal data', () => {
    const json = JSON.stringify(safe);
    for (const secret of ['Labour', 'Oth. Amt', 'Tag No', 'HUID', 'purchase_inward_id', 'is_blocked_for_dispatch', 'design_code']) expect(json).not.toContain(secret);
  });
  it('never sends the tag details of System details, and they do not change the diamond weight customers see', () => {
    const tags = { 'Vch No': 'V-1', 'Vch Date': '2026-04-05', 'Center Name': 'MAIN', Pcs: '2', 'Tag Labour Rate': '900', 'Oth Gold Wt': '0.4', 'Di. Pcs': '14', 'Di. Amt': '45500', 'Tag Di. Wt': '9.9', 'Cost MRP': '125000', MRP: '150000' };
    const metadata = { Item: 'D.RING', 'Di. Wt': '3.99' };
    expect(toPublicProduct({ id: 'p2', name: 'Ring', metadata: { ...metadata, ...tags } })).toEqual(toPublicProduct({ id: 'p2', name: 'Ring', metadata }));
  });
  it('never sends the photos that are only for the CMS', () => {
    expect(safe).not.toHaveProperty('system_photos');
    expect(JSON.stringify(safe)).not.toContain('counter.jpg');
  });
  it('keeps what the mobile app reads and adds the customer facts', () => {
    expect(Object.keys(safe.metadata!)).toEqual(['Item', 'Cntr Name', 'Gross Wt', 'Net Wt', 'To Day Tot. Sales Amt']);
    expect(safe.facts).toMatchObject({ primary_metal: 'GOLD', purity: '22K', net_weight: 52.63, is_hallmarked: true });
  });
});

it('rankSimilar puts the closest match first', () => {
  const ring = (id: string, material: string, purity: string, weight: number, collection_id: string | null = null) => ({
    id,
    collection_id,
    components: [{ component_type: 'METAL', material, purity, weight }],
  });
  const ranked = rankSimilar(ring('me', 'GOLD', '22K', 5, 'bridal'), [
    ring('platinum', 'PLATINUM', '950', 5),
    ring('gold18', 'GOLD', '18K', 5),
    ring('heavy', 'GOLD', '22K', 50),
    ring('close', 'GOLD', '22K', 5.1),
    ring('collection', 'GOLD', '22K', 5, 'bridal'),
  ]);
  expect(ranked.map((r) => r.id)).toEqual(['collection', 'close', 'heavy', 'gold18', 'platinum']);
});
