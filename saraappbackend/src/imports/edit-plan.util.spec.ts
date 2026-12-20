import { describe, expect, it } from 'vitest';
import { currentCells, planEdit, type CurrentProduct } from './edit-plan.util';
import { COLUMNS, SHEET_COLUMNS, readHeaders, type ImportContext } from './import-plan.util';

const ctx: ImportContext = {
  categories: [
    { id: 'rings', name: 'Rings', slug: 'rings', parent_id: null, attribute_schema: [{ key: 'ring_size', label: 'Ring size' }] },
    { id: 'bands', name: 'Bands', slug: 'bands', parent_id: 'rings' },
    { id: 'chain', name: 'Chain', slug: 'chain', parent_id: null },
  ],
  collections: [{ id: 'bridal', name: 'Bridal', slug: 'bridal' }],
  branches: [{ id: 'b1', code: 'GOLD', name: 'Gold Section' }, { id: 'b2', code: 'WAG', name: 'Waghodia' }],
  existing: new Map([['R-1', { id: 'p1', category_id: 'bands' }], ['R-2', { id: 'p2', category_id: 'rings' }], ['GONE', { id: 'p9', category_id: null, is_deleted: true }]]),
  slugs: new Map([['ring-1', 'R-1'], ['ring-2', 'R-2']]),
};
const base: CurrentProduct = {
  id: 'p1', sku: 'R-1', name: 'Gold Ring', slug: 'ring-1', description: 'Line 1\nLine 2', short_description: null, status: 'ACTIVE', is_featured: false, brand: 'SARA',
  keywords: ['floral', 'daily'], category_id: 'bands', collection_id: null, product_type: 'JEWELLERY', gross_weight: 5.2, net_weight: 5, updated_at: new Date('2026-12-20T10:00:00Z'),
  metadata: { Metal: 'GOLD', Purity: '22K', 'Net Wt': 5, 'Labour Rate': 9 }, attributes: null, category: { slug: 'bands' },
  components: [
    { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 5 },
    { component_type: 'MAKING', percentage_charge: 12, fixed_charge: 0 },
  ],
  branches: [{ branch_id: 'b1', availability_status: 'ACTIVE', branch: { code: 'GOLD' } }], images: [{ id: 'i1' }], jewelleryPieces: [], _count: { invoiceItems: 0, jewelleryPieces: 0 },
};
const second: CurrentProduct = { ...base, id: 'p2', sku: 'R-2', name: 'Plain Ring', slug: 'ring-2', category_id: 'rings', components: [], metadata: {}, net_weight: null, gross_weight: null, branches: [], keywords: [] };

/** The row the download writes for a product. */
const download = (p: CurrentProduct) => {
  const cells = currentCells(p, ctx);
  return Object.fromEntries([
    ...COLUMNS.map((c) => [c.header, cells.get(c.key) ?? '']),
    ['Attribute: Ring size', ''],
    [SHEET_COLUMNS.action, ''],
    [SHEET_COLUMNS.last_changed, p.updated_at.toISOString()],
    [SHEET_COLUMNS.product_id, p.id],
  ]) as Record<string, unknown>;
};
const edit = (rows: Array<Record<string, unknown>>, options: Parameters<typeof planEdit>[4] = { canDelete: true }, products = [base, second], c = ctx) =>
  planEdit(rows.map((values, i) => ({ row: i + 2, values })), readHeaders([...new Set(rows.flatMap((r) => Object.keys(r)))]).mapped, c, products, options);
const one = (change: Record<string, unknown>, p = base, options?: Parameters<typeof planEdit>[4]) => edit([{ ...download(p), ...change }], options, [p, p.id === 'p1' ? second : base])[0];
const shown = (row: ReturnType<typeof one>) => row.changes.map((c) => `${c.label}: ${c.from} -> ${c.to}`);

describe('planEdit', () => {
  it('finds no change in a file that was not edited', () => {
    expect(edit([download(base), download(second)]).map((r) => [r.action, r.changes])).toEqual([['unchanged', []], ['unchanged', []]]);
  });

  it('does not count another way of writing the same value as a change', () => {
    const same = {
      Purity: '22 kt', 'Net Weight (g)': '5.00', Keywords: ' floral,daily ', Category: 'ring', Status: 'active', Featured: 'no', Description: 'Line 1\r\nLine 2 ', Metal: 'gold', 'Making Charge %': 12,
    };
    expect(shown(one(same))).toEqual([]);
  });

  it('writes only what differs, and shows old and new', () => {
    const row = one({ Name: 'Gold  Band', Brand: 'CLEAR', 'Available At': 'WAG, GOLD', Featured: 'Yes', Description: '' });
    expect(row.action).toBe('update');
    expect(shown(row)).toEqual(['Name: Gold Ring -> Gold  Band', 'Brand: SARA -> ', 'Featured: No -> Yes', 'Available At: GOLD -> WAG, GOLD']);
    expect(row.patch).toEqual({
      fields: { name: 'Gold Band', brand: null, is_featured: true }, metadata: {}, removeMetadata: [], attributes: {}, branchIds: ['b2', 'b1'],
    });
  });

  it('rebuilds the price details from the new weight and keeps the making charge', () => {
    const row = one({ 'Net Weight (g)': 4.5, Purity: '18K' });
    expect(row.patch!.components).toMatchObject([{ component_type: 'METAL', purity: '18K', weight: 4.5 }, { component_type: 'MAKING', percentage_charge: 12 }]);
    expect(row.patch).toMatchObject({ fields: { net_weight: 4.5 }, metadata: { Purity: '18K' }, removeMetadata: expect.arrayContaining(['Net Wt', 'Purity']) });
    expect(one({ 'Making Charge %': 0 }).patch!.components![1]).toMatchObject({ percentage_charge: 0 });
    expect(one({ 'Making Charge %': 'CLEAR' }).patch!.components).toHaveLength(1); // now the pricing rule decides
    expect(one({ 'Net Weight (g)': 'CLEAR' }).patch!.components).toEqual([]); // no weight, no price
    expect(one({ 'Net Weight (g)': 0 }).action).toBe('unchanged'); // 0 = not filled in
  });

  it('does not create price details just because a weight was filled in', () => {
    expect(one({ 'Net Weight (g)': 3 }, second).patch!.components).toBeUndefined();
    const priced = one({ 'Net Weight (g)': 3, 'Gross Weight (g)': 3, Metal: 'Gold', Purity: '22K', 'Making Rs per gram': 900 }, second);
    expect(priced.patch!.components).toMatchObject([{ weight: 3 }, { per_gram_charge: 900 }]);
  });

  it('moves to another category and drops the subcategory that no longer fits', () => {
    expect(one({ Category: 'Chain' }).patch!.fields).toEqual({ category_id: 'chain' });
    expect(one({ Category: 'CLEAR', Subcategory: 'CLEAR' }).patch!.fields).toEqual({ category_id: null });
    expect(one({ Subcategory: 'CLEAR' }).patch!.fields).toEqual({ category_id: 'rings' });
  });

  it('keeps Product Type and Is Coin in step', () => {
    expect(one({ 'Product Type': 'COIN' }).patch!.fields).toEqual({ product_type: 'COIN' });
    expect(one({ 'Is Coin': 'Yes' }).patch!.fields).toEqual({ product_type: 'COIN' });
    expect(one({ 'Is Coin': 'No' }, { ...base, product_type: 'COIN' }).patch!.fields).toEqual({ product_type: 'JEWELLERY' });
  });

  it('sets and clears a filter attribute', () => {
    expect(one({ 'Attribute: Ring size': 14 }, { ...second, category: { slug: 'rings', attribute_schema: ctx.categories[0].attribute_schema } }).patch!.attributes).toEqual({ ring_size: '14' });
    const sized = { ...second, category: { slug: 'rings', attribute_schema: ctx.categories[0].attribute_schema }, attributes: { ring_size: '12' } };
    expect(one({ 'Attribute: Ring size': 'CLEAR' }, sized).patch!.attributes).toEqual({ ring_size: null });
  });

  it('changes the SKU of the same product, but not to one in use', () => {
    const row = one({ SKU: 'R-100' });
    expect(row).toMatchObject({ action: 'update', existingId: 'p1', sku: 'R-1', patch: { fields: { sku: 'R-100' } } });
    expect(row.warnings.join()).toContain('The SKU changes to R-100');
    expect(one({ SKU: 'R-2' }).errors.join()).toContain('already used by another product');
    expect(one({ SKU: 'GONE' }).errors.join()).toContain('a deleted product');
  });

  it('only checks the details that are changed', () => {
    const broken = { ...base, net_weight: 9 }; // saved above the gross weight
    expect(one({ Name: 'New' }, broken).errors).toEqual([]);
    expect(one({ 'Net Weight (g)': 8 }, broken).errors.join()).toContain('higher than Gross Weight');
    expect(one({ Purity: '21K' }).errors.join()).toContain("Purity '21K' is not valid");
    expect(one({ Name: 'CLEAR' }).errors).toEqual(['Name cannot be empty']);
  });

  it('warns when the product was changed after the download', () => {
    const newer = { ...base, updated_at: new Date('2026-12-21T00:00:00Z') };
    const old = { ...download(base), Name: 'X' };
    expect(edit([old], undefined, [newer])[0]).toMatchObject({ action: 'update', stale: true });
    expect(edit([old], undefined, [base])[0].stale).toBe(false);
  });

  it('protects weights of tagged pieces and products with several metal parts', () => {
    const tagged = { ...base, jewelleryPieces: [{ material: 'GOLD', purity: '22K', actual_net_weight_gm: 5 }] };
    expect(one({ 'Net Weight (g)': 4 }, tagged).errors.join()).toContain('tagged piece');
    expect(one({ 'Making Charge %': 10 }, tagged).errors).toEqual([]);
    const twoTone = { ...base, components: [...base.components, { component_type: 'METAL', material: 'SILVER', purity: '92.5', weight: 1 }] };
    expect(one({ 'Making Charge %': 10 }, twoTone).errors.join()).toContain('several metal');
    expect(one({ Name: 'X' }, twoTone).action).toBe('update');
  });

  it('deletes only with DELETE, the right role and a product that is not in use', () => {
    expect(one({ Action: 'delete' })).toMatchObject({ action: 'delete', existingId: 'p1' });
    expect(one({ Action: 'remove' }).errors.join()).toContain("Action 'remove' is not known");
    expect(one({ Action: 'DELETE' }, base, { canDelete: false }).errors.join()).toContain('Only an Admin');
    expect(one({ Action: 'DELETE' }, { ...base, _count: { invoiceItems: 1, jewelleryPieces: 0 } }).errors.join()).toContain('on a bill');
    expect(one({ Action: 'DELETE' }, { ...base, _count: { invoiceItems: 0, jewelleryPieces: 1 } }).errors.join()).toContain('tagged piece');
    // A row taken out of the file is simply not there
    expect(edit([download(base)]).map((r) => r.sku)).toEqual(['R-1']);
  });

  it('adds new rows, finds products by SKU without the ID, and reports a row that is there twice', () => {
    const rows = edit([{ SKU: 'R-1', Name: 'Found by SKU' }, { SKU: 'NEW', Name: 'New Ring', Category: 'Rings' }, { SKU: 'GONE', Name: 'Back' }, { SKU: 'R-1', Name: 'Again' }, { ...download(second), SKU: 'NEW' }]);
    expect(rows.map((r) => r.action)).toEqual(['update', 'create', 'create', 'error', 'error']);
    expect(rows[2]).toMatchObject({ existingId: 'p9', restores: true });
    expect(rows[1].product).toMatchObject({ slug: 'new-ring' });
  });

  it('counts new photos in the ZIP as a change', () => {
    expect(one({}, base, { canDelete: true, photos: new Map([['R-1', 2]]) })).toMatchObject({ action: 'update', changes: [{ key: 'images', from: '1' }], patch: { fields: {} } });
  });
});
