import { describe, expect, it } from 'vitest';
import { inStoreBranchIds, productFacts } from './product-facts.util';

const piece = (current_status: string, barcode = 'BC-1') => ({ barcode, current_status, material: 'GOLD', purity: '22K' });
const base = { name: 'Ring', product_type: 'JEWELLERY', components: [], branches: [{ availability_status: 'ACTIVE', stock_quantity: 1, branch: { status: 'ACTIVE' } }] };

describe('productFacts sold-out state for tagged designs', () => {
  it('is available while a tagged piece sits at a showroom counter', () => {
    const facts = productFacts({ ...base, jewelleryPieces: [piece('COUNTER_AVAILABLE')] });
    expect(facts.sold_out).toBe(false);
    expect(facts.availability).toBe('IN_STORE');
  });

  it('is sold out when every tagged piece has left the counter, even if branch stock says 1', () => {
    const facts = productFacts({ ...base, jewelleryPieces: [piece('SOLD'), piece('PENDING_BILLING')] });
    expect(facts.sold_out).toBe(true);
    expect(facts.availability).toBe('ON_REQUEST');
  });

  it('is not sold out for an ordinary catalogue item without tagged pieces', () => {
    const facts = productFacts({ ...base, jewelleryPieces: [] });
    expect(facts.sold_out).toBe(false);
    expect(facts.availability).toBe('IN_STORE');
  });
});

describe('showrooms where a product is in stock', () => {
  const at = (branch_id: string, over: object = {}) => ({ branch_id, availability_status: 'ACTIVE', stock_quantity: 1, branch: { status: 'ACTIVE' }, ...over });
  const tag = (current_branch_id: string, current_status = 'COUNTER_AVAILABLE') => ({ ...piece(current_status), current_branch_id });

  it('are the ones with stock, for a product without tagged pieces', () => {
    const branches = [at('gold'), at('silver'), at('empty', { stock_quantity: 0 }), at('off', { availability_status: 'INACTIVE' }), at('closed', { branch: { status: 'INACTIVE' } })];
    expect(inStoreBranchIds({ branches })).toEqual(['gold', 'silver']);
    expect(inStoreBranchIds({})).toEqual([]);
  });

  it('are the ones with a piece at the counter, for a tagged product', () => {
    const jewelleryPieces = [tag('race'), tag('race'), tag('gold', 'SOLD'), tag('waghodia', 'IN_TRANSIT')];
    expect(inStoreBranchIds({ branches: [at('gold')], jewelleryPieces })).toEqual(['race']);
  });

  it('are none once every piece is sold', () => {
    expect(inStoreBranchIds({ branches: [at('gold')], jewelleryPieces: [{ current_status: 'SOLD' }] })).toEqual([]);
  });
});
