import { describe, expect, it, vi } from 'vitest';
import { PricingEngineService } from './pricing-engine.service';
import type { ActivePricingRule } from './pricing-rules.util';
import type { ProductComponentLike } from './pricing-engine.types';

/**
 * A Fixed product: its metal line has purity FIXED and fixed_charge = the price including GST.
 * The customer price stays what was typed; GST is worked out of it with the GST % of the moment.
 */
const config = (gst = 3) =>
  ({
    branch_id: null,
    default_gst_rate: gst,
    rounding_mode: 'NEAREST_RUPEE',
    default_making_charge_pct: 12,
    cashier_max_discount_pct: 0,
    allow_manual_rate_override: false,
    require_customer_phone: false,
    require_supervisor_for_reversal: false,
    reversal_window_days: 0,
    whatsapp_enabled: false,
  }) as never;
const snapshot = (rules: ActivePricingRule[] = []) => ({ rates: [], finenessByKey: new Map(), rules, categoryParents: new Map(), fetchedAt: 0 }) as never;
const fixed = (price: number) => ({ component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 25, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: price });

function engine() {
  const service = new PricingEngineService({} as never);
  // No Live Rates at all: a Fixed price must not need one
  vi.spyOn(service as unknown as Record<string, () => unknown>, 'resolveComponentRate').mockResolvedValue(null);
  return service;
}
const price = (components: ProductComponentLike[], gst = 3, rules: ActivePricingRule[] = []) =>
  engine().computeProductBreakupFromData({ id: 'p1', sku: 'SVR-101', components }, snapshot(rules), config(gst));

describe('Fixed price', () => {
  it('a Fixed product costs the typed price, GST included', async () => {
    const result = await price([fixed(1030)]);
    expect(result.price).toBe(1030);
    expect(result.price_breakup).toMatchObject({ subtotal: 1000, gst: 30, total: 1030, making: 0, stone: 0, other: 0, diamond: 0, discount: 0 });
    expect(result.metal_rate).toBeNull();
    expect(result.fixed_price).toBe(true);
    expect(result.rate_missing).toBeUndefined();
  });

  it('when GST becomes 5% the customer price stays', async () => {
    const result = await price([fixed(1030)], 5);
    expect(result.price).toBe(1030);
    expect(result.gst_rate).toBe(5);
    expect(result.price_breakup).toMatchObject({ subtotal: 981, gst: 49, total: 1030 });
  });

  it('labour, sub-item amounts and discount rules do not change it', async () => {
    const discount: ActivePricingRule = {
      id: 'd1', type: 'DISCOUNT', method: 'PERCENT', value: 10, discount_on: 'TOTAL',
      product_id: null, category_id: null, material: null, purity: null, branch_id: null, starts_at: new Date(0), ends_at: null,
    };
    const result = await price([fixed(1030), { component_type: 'MAKING', percentage_charge: 10 }, { component_type: 'OTHER', fixed_charge: 500 }], 3, [discount]);
    expect(result.price).toBe(1030);
    expect(result.price_breakup).toMatchObject({ subtotal: 1000, gst: 30, discount: 0, making: 0, other: 0 });
  });

  it('no price typed: no price', async () => {
    const result = await price([fixed(0)]);
    expect(result.price).toBe(0);
    expect(result.rate_missing).toBe('The fixed price is not set, so there is no price.');
  });
});
