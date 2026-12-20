import { describe, expect, it } from 'vitest';
import { calculatePrice, toRupees } from './price-kernel';
import { applyPriceHold, PRICE_HOLD_MS, type SavedBillItem } from './price-hold.util';
import { matchingRules, type ActivePricingRule } from './pricing-rules.util';

describe('calculatePrice', () => {
  const ring = { metals: [{ weight: 5, rate: 12000 }], making: { percent: 10 }, gst_rate: 3 };

  it('gives the examples of the approved plan', () => {
    expect(calculatePrice(ring)).toMatchObject({ metal: 60000, making: 6000, subtotal: 66000, gst: 1980, total: 67980 });
    expect(calculatePrice({ ...ring, metals: [{ weight: 5, rate: 12200 }] })).toMatchObject({ metal: 61000, making: 6100, gst: 2013, total: 69113 });
    // Example 3 without wastage, which the shop does not charge
    expect(
      calculatePrice({ ...ring, diamonds: [{ carats: 0.25, rate: 80000 }], stone: 1500, discounts: [{ rule_id: 'd', on: 'MAKING', method: 'PERCENT', value: 10 }] }),
    ).toMatchObject({ diamond: 20000, stone: 1500, subtotal: 87500, discount: 600, taxable: 86900, gst: 2607, total: 89507 });
  });

  it('calculates making per gram, fixed and combined', () => {
    expect(calculatePrice({ ...ring, making: { per_gram: 850 } }).making).toBe(4250);
    expect(calculatePrice({ ...ring, making: { fixed: 2000 } }).making).toBe(2000);
    expect(calculatePrice({ ...ring, making: { percent: 5, per_gram: 100, fixed: 250 }, quantity: 2 }).making).toBe(6000 + 1000 + 500);
  });

  it('multiplies exactly where normal numbers do not', () => {
    // 1.005 x 100 is 100.49999999999999 in JavaScript and would round down
    expect(Math.round(1.005 * 100)).toBe(100);
    expect(calculatePrice({ metals: [{ weight: 1.005, rate: 100 }], gst_rate: 0 }).metal).toBe(101);
    expect(toRupees(0.5)).toBe(1);
  });

  it('handles very small and very large weights, and parts always add up', () => {
    for (const [weight, rate] of [[0.001, 1], [0.013, 150.6], [99999.999, 25000], [7.572, 11570.35]]) {
      const p = calculatePrice({ ...ring, metals: [{ weight, rate }], stone: 1234.5, typed_discount: { percent: 3.33 } });
      expect(p.metal + p.making + p.diamond + p.stone + p.other).toBe(p.subtotal);
      expect(p.subtotal - p.discount + p.gst).toBe(p.total);
    }
  });

  it('uses only the best discount, and never more than its base', () => {
    const rules = [
      { rule_id: 'making', on: 'MAKING' as const, method: 'PERCENT' as const, value: 50 }, // 3000
      { rule_id: 'total', on: 'TOTAL' as const, method: 'PERCENT' as const, value: 4 }, // 2640
    ];
    expect(calculatePrice({ ...ring, discounts: rules })).toMatchObject({ discount: 3000, discount_rule_id: 'making' });
    expect(calculatePrice({ ...ring, discounts: rules, typed_discount: { amount: 1000 } })).toMatchObject({ discount: 3000, discount_rule_id: 'making' });
    expect(calculatePrice({ ...ring, discounts: rules, typed_discount: { amount: 4000 } })).toMatchObject({ discount: 4000, discount_rule_id: null });
    expect(calculatePrice({ ...ring, discounts: [{ rule_id: 'x', on: 'MAKING', method: 'FIXED', value: 99999 }] }).discount).toBe(6000);
  });
});

describe('matchingRules', () => {
  const now = new Date('2026-12-18T10:00:00Z');
  const rule = (id: string, scope: Partial<ActivePricingRule>): ActivePricingRule => ({
    id, type: 'MAKING', method: 'PERCENT', value: 1, discount_on: null, product_id: null, category_id: null, material: null, purity: null,
    branch_id: null, starts_at: new Date('2026-01-01'), ends_at: null, ...scope,
  });
  const parents = new Map<string, string | null>([['studs', 'earrings'], ['earrings', null], ['rings', null]]);
  const item = { product_id: 'p1', category_id: 'studs', material: 'gold', purity: '22K', branch_id: 'b1' };
  const order = (rules: ActivePricingRule[], at = now) => matchingRules(rules, 'MAKING', item, parents, at).map((r) => r.id);

  it('orders product, category, parent category, purity, metal, default; branch wins at the same level', () => {
    const rules = [
      rule('default', {}), rule('default-b1', { branch_id: 'b1' }), rule('gold', { material: 'GOLD' }), rule('22k', { material: 'GOLD', purity: '22K' }),
      rule('earrings', { category_id: 'earrings' }), rule('earrings-b1', { category_id: 'earrings', branch_id: 'b1' }), rule('studs', { category_id: 'studs' }),
      rule('product', { product_id: 'p1' }),
      rule('other-branch', { branch_id: 'b2' }), rule('silver', { material: 'SILVER' }), rule('rings', { category_id: 'rings' }), rule('p2', { product_id: 'p2' }),
    ];
    expect(order(rules)).toEqual(['product', 'studs', 'earrings-b1', 'earrings', '22k', 'gold', 'default-b1', 'default']);
  });

  it('follows start and end times, and a temporary rule goes before the permanent one', () => {
    const rules = [rule('always', {}), rule('diwali', { starts_at: new Date('2026-12-18T09:00:00Z'), ends_at: new Date('2026-12-18T11:00:00Z') })];
    expect(order(rules, new Date('2026-12-18T08:59:59Z'))).toEqual(['always']);
    expect(order(rules)).toEqual(['diwali', 'always']);
    expect(order(rules, new Date('2026-12-18T11:00:00Z'))).toEqual(['always']);
  });

  it('survives a category that is its own parent', () => {
    expect(matchingRules([rule('a', { category_id: 'x' })], 'MAKING', { category_id: 'x' }, new Map([['x', 'x']]), now)).toHaveLength(1);
  });
});

describe('applyPriceHold', () => {
  const saved: SavedBillItem = {
    piece_id: 'pc1', item_name: 'Ring', material: 'GOLD', purity: '22K', quantity: 1, net_weight_gm: 5, rate_per_gm: 12000, making_charge: 6000,
    stone_charge: 500, discount_amount: 0, gst_rate: 3, created_at: new Date('2026-12-18T10:00:00Z'),
  };
  const item = { piece_id: 'pc1', item_name: 'Ring', material: 'GOLD', purity: '22K', quantity: 1, net_weight_gm: 5 };
  const start = saved.created_at.getTime();

  it('keeps the price for 24 hours and not longer', () => {
    expect(applyPriceHold([saved], item, start + PRICE_HOLD_MS - 1).held).toMatchObject({ rate_per_gm: 12000, making_charge: 6000, stone_charge: 500 });
    expect(applyPriceHold([saved], item, start + PRICE_HOLD_MS).held).toBeUndefined();
  });

  it('does not treat the old values the screen sends back as typed by staff', () => {
    const old = { ...item, rate_per_gm: 12000, making_charge: 6000, stone_charge: 500 };
    expect(applyPriceHold([saved], old, start + PRICE_HOLD_MS).typed).toEqual({ rate_per_gm: undefined, making_charge: undefined, stone_charge: undefined, discount_amount: undefined });
    expect(applyPriceHold([saved], { ...old, rate_per_gm: 11000 }, start).typed.rate_per_gm).toBe(11000);
  });

  it('prices the item again when its weight or purity changed', () => {
    expect(applyPriceHold([saved], { ...item, net_weight_gm: 6 }, start).held).toBeUndefined();
    expect(applyPriceHold([saved], { ...item, purity: '18K' }, start).held).toBeUndefined();
  });
});
