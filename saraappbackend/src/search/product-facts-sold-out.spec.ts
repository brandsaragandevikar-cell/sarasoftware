import { describe, expect, it } from 'vitest';
import { productFacts } from './product-facts.util';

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
