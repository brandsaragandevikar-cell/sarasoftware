import { describe, expect, it } from 'vitest';
import { matchImagesToSkus, planImport, readHeaders, toSlug, type DuplicatePolicy, type ImportContext } from './import-plan.util';

const context = (over: Partial<ImportContext> = {}): ImportContext => ({
  categories: [
    { id: 'rings', name: 'Rings', slug: 'rings', parent_id: null, attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] },
    { id: 'band', name: 'Bands', slug: 'bands', parent_id: 'rings' },
    { id: 'ne', name: 'Necklace & Earrings', slug: 'necklace-earring', parent_id: null },
    { id: 'coins', name: 'Coins & Bullion', slug: 'coins-bullion', parent_id: null },
  ],
  collections: [{ id: 'bridal', name: 'Bridal 2026', slug: 'bridal-2026' }],
  branches: [{ id: 'b1', code: 'GOLD', name: 'SARA - Gold Section' }],
  existing: new Map([['OLD-1', { id: 'p-old', category_id: 'rings' }]]),
  slugs: new Map([['gold-ring', 'OLD-1']]),
  ...over,
});

const plan = (rows: Array<Record<string, unknown>>, policy: DuplicatePolicy = 'reject', ctx = context()) => {
  const headers = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return planImport(rows.map((values, i) => ({ row: i + 2, values })), readHeaders(headers).mapped, ctx, policy);
};
const good = { SKU: 'N-1', Name: 'Flower Ring', Category: 'Rings', Metal: 'Gold', Purity: '22K', 'Gross Weight (g)': 5.2, 'Net Weight (g)': 5 };

describe('columns', () => {
  it('names the missing required columns', () => {
    expect(readHeaders(['Category', 'Purity']).missing).toEqual(['SKU', 'Name']);
  });
  it('understands the ERP export and reports columns it does not know', () => {
    const { mapped, unknown, missing } = readHeaders(['sku', 'name', 'Gross Wt', 'Net Wt', 'Di. Wt', 'short_description', 'Labour Rate']);
    expect(missing).toEqual([]);
    expect([...mapped.values()]).toEqual(['sku', 'name', 'gross_weight', 'net_weight', 'diamond_weight', 'short_description']);
    expect(unknown).toEqual(['Labour Rate']);
  });
});

describe('planImport', () => {
  it('a valid row becomes a new product', () => {
    const [row] = plan([good]);
    expect(row).toMatchObject({ row: 2, sku: 'N-1', action: 'create', errors: [] });
    expect(row.product).toMatchObject({ slug: 'flower-ring', fields: { name: 'Flower Ring', category_id: 'rings', gross_weight: 5.2, net_weight: 5 } });
    expect(row.product!.metadata).toMatchObject({ Metal: 'GOLD', Purity: '22K' });
  });

  it.each([
    [{ Category: 'Ringz' }, "Category 'Ringz' does not exist"],
    [{ Metal: 'Brass' }, "Metal 'Brass' is not"],
    [{ Purity: '21K' }, "Purity '21K' is not valid for gold"],
    [{ Metal: 'Silver', Purity: '22K' }, "Purity '22K' is not valid for silver"],
    [{ 'Net Weight (g)': 'five' }, "Net Weight 'five' is not a valid number"],
    [{ 'Net Weight (g)': -1 }, "Net Weight '-1' is not a valid number"],
    [{ 'Net Weight (g)': 9 }, 'Net Weight 9 is higher than Gross Weight 5.2'],
    [{ Name: '' }, 'Name is missing'],
    [{ SKU: '' }, 'SKU is missing'],
    [{ Status: 'LIVE' }, "Status 'LIVE' is not"],
    [{ 'Is Coin': 'maybe' }, 'Is Coin must be Yes or No'],
    [{ 'Is Coin': 'Yes', 'Product Type': 'JEWELLERY' }, 'Is Coin is Yes but Product Type is JEWELLERY'],
    [{ 'Image URL': 'ring.jpg' }, 'must start with https://'],
    [{ 'Available At': 'MARS' }, "Branch 'MARS' does not exist"],
    [{ Category: 'Necklace Earring', Subcategory: 'Bands' }, "does not belong to 'Necklace & Earrings'"],
    [{ Category: 'Coins & Bullion', 'Attribute: Ring size': '12' }, "'Ring size' is not a filter attribute"],
  ])('reports %j', (change, message) => {
    const [row] = plan([{ ...good, ...change }]);
    expect(row.action).toBe('error');
    expect(row.errors.join(' ')).toContain(message);
    expect(row.product).toBeUndefined();
  });

  it('gives each error its Excel row, and a bad row does not affect the others', () => {
    const rows = plan([good, { ...good, SKU: 'N-2', Purity: '21K' }, { ...good, SKU: 'N-1' }]);
    expect(rows.map((r) => [r.row, r.action])).toEqual([[2, 'create'], [3, 'error'], [4, 'error']]);
    expect(rows[2].errors[0]).toBe('SKU N-1 is already used in row 2 of this file');
  });

  it('follows the chosen rule for existing products', () => {
    const row = { ...good, SKU: 'OLD-1' };
    expect(plan([row], 'reject')[0]).toMatchObject({ action: 'error', errors: ['SKU OLD-1 already exists'] });
    expect(plan([row], 'skip')[0]).toEqual(expect.objectContaining({ action: 'skip', errors: [] }));
    expect(plan([row], 'update')[0]).toMatchObject({ action: 'update', existingId: 'p-old' });
  });

  it('an update writes only the filled-in cells and never changes the web address', () => {
    const [row] = plan([{ SKU: 'OLD-1', Name: 'New name', Slug: 'other', Description: '', Status: '' }], 'update');
    expect(row.product!.fields).toEqual({ name: 'New name' });
    expect(row.product!.slug).toBeUndefined();
  });

  it('makes safe, unique web addresses', () => {
    const rows = plan([{ ...good, Name: 'Gold Ring' }, { ...good, SKU: 'GBG-1&GBG-2', Slug: 'bangles-GBG-1&GBG-2' }, { ...good, SKU: 'GDR/7' }, { ...good, SKU: 'GDR/8' }]);
    expect(rows.map((r) => r.product!.slug)).toEqual(['gold-ring-n-1', 'bangles-gbg-1-gbg-2', 'flower-ring', 'flower-ring-gdr-8']);
    expect(toSlug('  Café & Kadā / 22K ')).toBe('cafe-kada-22k');
  });

  it('accepts ERP rows: zero means empty, Excel errors are ignored with a warning', () => {
    const [row] = plan([{ sku: 'E-1', name: 'Chain', 'Gross Wt': '0', 'Net Wt': '2.22', 'Di. Wt': '#N/A', 'Cntr Name': 'DBG-1' }]);
    expect(row).toMatchObject({ action: 'create', product: { fields: { name: 'Chain', net_weight: 2.22 }, branchIds: ['b1'] } });
    expect(row.warnings.join()).toContain('#N/A');
  });

  it('marks coins and keeps several materials', () => {
    expect(plan([{ ...good, 'Is Coin': 'Yes' }])[0].product!.fields.product_type).toBe('COIN');
    expect(plan([{ ...good, Metal: 'Gold, Diamond', Purity: '18K' }])[0].product!.metadata.Metal).toBe('GOLD, DIAMOND');
  });

  it('sets up a live price only when every part of it is known', () => {
    const priced = { ...good, 'Making Charge %': 12 };
    expect(plan([priced])[0].product!.components).toMatchObject([
      { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 5 },
      { component_type: 'MAKING', percentage_charge: 12 },
    ]);
    const diamond = plan([{ ...priced, 'Diamond Weight (ct)': 0.5 }])[0];
    expect(diamond.product!.components).toBeUndefined();
    expect(diamond.warnings.join()).toContain('stays on request');
    const noRate = context({ missingRates: new Map([['GOLD 22K', 'Gold 22K price is not set.']]) });
    expect(plan([priced], 'reject', noRate)[0].errors).toEqual(['Gold 22K price is not set.']);
  });

  it('never imports the sample row', () => {
    expect(plan([{ ...good, SKU: 'SAMPLE-001' }])).toEqual([]);
  });
});

describe('matchImagesToSkus', () => {
  it('matches a photo to its own product, not to one whose code starts the same', () => {
    const { bySku, unmatched } = matchImagesToSkus(
      ['GDR-1_1.JPG', 'GDR-1013_2.JPG', 'GDR-1013_1.JPG', 'GDR-391.JPG', 'GBG-1GBG-2_1.JPG', 'GDR_719_1.JPG', 'GDR-9 (2).png', 'other.jpg'],
      ['GDR-1', 'GDR-1013', 'GDR-39', 'GDR-391', 'GBG-1&GBG-2', 'GDR/719', 'GDR-9'],
    );
    expect(Object.fromEntries(bySku)).toEqual({
      'GDR-1': ['GDR-1_1.JPG'],
      'GDR-1013': ['GDR-1013_1.JPG', 'GDR-1013_2.JPG'],
      'GDR-391': ['GDR-391.JPG'],
      'GBG-1&GBG-2': ['GBG-1GBG-2_1.JPG'],
      'GDR/719': ['GDR_719_1.JPG'],
      'GDR-9': ['GDR-9 (2).png'],
    });
    expect(unmatched).toEqual(['other.jpg']);
  });
});
