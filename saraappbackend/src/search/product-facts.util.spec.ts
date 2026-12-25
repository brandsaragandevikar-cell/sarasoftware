import { describe, expect, it } from 'vitest';
import { attributeSchema, normalizePurity, productFacts } from './product-facts.util';

/** Rows as they are in the imported ERP sheet of the live catalogue. */
const sheet = (name: string, metadata: Record<string, unknown>, description = '') => productFacts({ name, metadata, description });

describe('productFacts: imported products', () => {
  it('22K gold bangles', () => {
    const f = sheet('Bangles', { Item: 'BANGLES', 'Cntr Name': 'DBG-1', 'Gross Wt': '60.37', 'Net Wt': '52.63', 'Di. Wt': '0', HUID: 'Q717JL' }, '22 Karat Gold Bangles');
    expect(f).toMatchObject({ primary_metal: 'GOLD', materials: ['GOLD'], purity: '22K', gross_weight: 60.37, net_weight: 52.63, diamond_weight_ct: null, is_hallmarked: true });
  });

  it('silver is silver even when its description was copied from a gold set', () => {
    const f = sheet('Silver Necklace', { Item: 'S. NECKLACE', 'Cntr Name': 'SILVER - MRP', HUID: 0 }, '22 Karat Gold Pendant Set');
    expect(f).toMatchObject({ primary_metal: 'SILVER', materials: ['SILVER'], purity: '92.5', is_hallmarked: false, net_weight: null });
    expect(sheet('Silver Accessories', { Item: '', 'Cntr Name': '' }).primary_metal).toBe('SILVER');
  });

  it('a diamond ring is both Gold and Diamond', () => {
    const f = sheet('Diamond Ring', { Item: 'D.RING', 'Cntr Name': 'DBG-DIAMOND', 'Di. Wt': '3.99' }, 'luxurious 18 Karat Gold');
    expect(f).toMatchObject({ primary_metal: 'GOLD', materials: ['GOLD', 'DIAMOND'], purity: '18K', diamond_weight_ct: 3.99 });
  });

  it('a platinum ring named "Diamond Ring" without diamonds is Platinum only', () => {
    const f = sheet('Diamond Ring', { Item: 'PLATINUM RING', 'Cntr Name': 'DBG-DIAMOND', 'Di. Wt': '0' }, '18 Karat Gold');
    expect(f).toMatchObject({ primary_metal: 'PLATINUM', materials: ['PLATINUM'], purity: null });
  });

  it('reads 18K from the counter name and ignores Excel error cells', () => {
    expect(sheet('18K Gold Chain', { Item: 'CHAIN-18CT', 'Gross Wt': '0', 'Net Wt': '2.22', Size: '#REF!' })).toMatchObject({ purity: '18K', gross_weight: null, net_weight: 2.22 });
    expect(sheet('Maang Tikka', { Item: '#N/A', 'Cntr Name': '#N/A', 'Net Wt': '#N/A', HUID: '#N/A' }, '22 Karat Gold')).toMatchObject({ purity: '22K', net_weight: null, is_hallmarked: false });
  });

  it('hides a gross weight below the net weight', () => {
    expect(sheet('22 KARAT Earring', { 'Gross Wt': '2.72', 'Net Wt': '2.76' })).toMatchObject({ gross_weight: null, net_weight: 2.76 });
  });

  it('says nothing when nothing is known', () => {
    expect(productFacts({ name: 'Gift box' })).toMatchObject({ primary_metal: null, materials: [], purity: null, availability: 'ON_REQUEST' });
  });
});

describe('productFacts: CMS products', () => {
  it('components win over imported text', () => {
    const f = productFacts({
      name: '22K ring',
      metadata: { Item: 'S. RING' },
      components: [{ component_type: 'METAL', material: 'GOLD', purity: '14K', weight: 3 }],
    });
    expect(f).toMatchObject({ primary_metal: 'GOLD', purity: '14K', net_weight: 3 });
  });

  it('a Fixed product shows the purity known elsewhere, never FIXED', () => {
    const fixedSilver = { component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 25 };
    expect(productFacts({ name: 'Silver bowl', metadata: { Purity: '999' }, components: [fixedSilver] })).toMatchObject({ primary_metal: 'SILVER', purity: '999' });
    // Without another purity: the same as a silver product saved without a purity
    expect(productFacts({ name: 'Silver bowl', components: [fixedSilver] }).purity).toBe(productFacts({ name: 'Silver bowl', components: [{ ...fixedSilver, purity: null }] }).purity);
    expect(productFacts({ name: 'Gold coin', components: [{ ...fixedSilver, material: 'GOLD' }] }).purity).not.toBe('FIXED');
  });

  it('classifies coins by type or category, not by name', () => {
    expect(productFacts({ name: 'Lakshmi 10g', product_type: 'COIN' }).is_coin).toBe(true);
    expect(productFacts({ name: 'Lakshmi 10g', category: { slug: 'coins-bullion' } })).toMatchObject({ is_coin: true, product_type: 'COIN' });
    expect(productFacts({ name: 'Antique Coin Necklace' }).is_coin).toBe(false);
  });

  it('is in store only with stock in an open branch and an unsold piece', () => {
    const branches = [{ availability_status: 'ACTIVE', stock_quantity: 1, branch: { status: 'ACTIVE' } }];
    expect(productFacts({ branches }).availability).toBe('IN_STORE');
    expect(productFacts({ branches, jewelleryPieces: [{ current_status: 'SOLD' }] }).availability).toBe('ON_REQUEST');
    expect(productFacts({ branches: [{ ...branches[0], branch: { status: 'INACTIVE' } }] }).availability).toBe('ON_REQUEST');
  });

  it('shows only the attributes its category defines', () => {
    const category = { slug: 'rings', attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] };
    expect(productFacts({ category, attributes: { ring_size: '12', cost: '900' } }).attributes).toEqual([{ key: 'ring_size', label: 'Ring size', value: '12' }]);
    expect(productFacts({ category, metadata: { Size: '09 E' } }).attributes[0].value).toBe('9');
    expect(productFacts({ category, metadata: { Size: 'E' } }).attributes).toEqual([]);
    expect(productFacts({ category: { slug: 'bangles' }, metadata: { Size: '12' } }).attributes).toEqual([]);
  });
});

it('attributeSchema drops malformed entries', () => {
  expect(attributeSchema([{ key: 'a', label: 'A', unit: 'mm' }, { key: 'A b', label: 'x' }, { key: 'a', label: 'again' }, null, { key: 'c' }])).toEqual([{ key: 'a', label: 'A', unit: 'mm' }]);
  expect(attributeSchema('nope')).toEqual([]);
});

it('normalizePurity', () => {
  expect(['22 karat', '18kt', '9', '925', '950', ''].map(normalizePurity)).toEqual(['22K', '18K', '9K', '92.5', '950', null]);
});
