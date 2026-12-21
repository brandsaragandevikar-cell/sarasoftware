import { describe, expect, it, vi } from 'vitest';
import { PricingEngineService } from './pricing-engine.service';

/**
 * Product pricing rows, as the CMS grid saves them.
 * Metal row: labour % of its own metal value. Diamond, stone and other rows: the labour amount typed on that row.
 */
const snapshot = { rates: [], finenessByKey: new Map(), rules: [], categoryParents: new Map(), fetchedAt: 0 } as never;
const config = {
  branch_id: null,
  default_gst_rate: 3,
  rounding_mode: 'NONE',
  default_making_charge_pct: 12,
  cashier_max_discount_pct: 0,
  allow_manual_rate_override: false,
  require_customer_phone: false,
  require_supervisor_for_reversal: false,
  reversal_window_days: 0,
  whatsapp_enabled: false,
} as never;

function engineWith(goldPerGm = 9530, diamondPerCt = 1000) {
  const service = new PricingEngineService({} as never);
  // The rate and branch lookups are replaced with fixed values, so this runs without a database
  const engine = service as unknown as Record<string, (...args: unknown[]) => unknown>;
  vi.spyOn(engine, 'getRatesSnapshot').mockResolvedValue(snapshot);
  vi.spyOn(engine, 'getBranchBillingConfig').mockResolvedValue(config);
  vi.spyOn(engine, 'resolveComponentRate').mockImplementation(async (_s: unknown, material: unknown) =>
    material === 'DIAMOND' ? { ratePerBaseUnit: diamondPerCt, baseUnit: 'CT' } : { ratePerBaseUnit: goldPerGm, baseUnit: 'GM' },
  );
  return service;
}

const gold = (weight: number | undefined, percentage: number) => ({
  component_type: 'METAL', material: 'GOLD', purity: '18K', weight, weight_unit: 'GM', percentage_charge: percentage,
});

describe('product labour', () => {
  it('prices the sheet example: metal + 21% labour on the metal + a stone amount', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      { id: 'p1', sku: 'GC18-512', components: [gold(6.16, 21), { component_type: 'STONE', fixed_charge: 110 }] },
      snapshot,
      config,
    );
    expect(result.price_breakup).toMatchObject({ gold: 58705, making: 12328, stone: 110, subtotal: 71143, gst: 2134 });
    expect(result.price).toBe(73277);
  });

  it('uses the product Net Weight for a single metal row with no weight', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      { id: 'p1', sku: 'GC18-512', net_weight: 6.16, components: [gold(undefined, 21), { component_type: 'STONE', fixed_charge: 110 }] },
      snapshot,
      config,
    );
    expect(result.price_breakup).toMatchObject({ gold: 58705, making: 12328, subtotal: 71143 });
  });

  it('takes the typed labour amount of a diamond row, not a percentage', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      {
        id: 'p2',
        sku: 'DR-1',
        components: [gold(5, 0), { component_type: 'DIAMOND', material: 'DIAMOND', weight: 0.35, labour_amount: 500 }],
      },
      snapshot,
      config,
    );
    expect(result.price_breakup).toMatchObject({ gold: 47650, diamond: 350, making: 500, subtotal: 48500 });
  });

  it('keeps the category making rule when the product has no labour typed', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      { id: 'p3', sku: 'PL-1', components: [gold(5, 0)] },
      snapshot,
      config,
    );
    expect(result.making_source).toBe('DEFAULT');
  });

  it('computes labour from the metal row, not from the whole product, when two metal rows have different %', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      { id: 'p4', sku: 'MX', components: [gold(1, 10), { ...gold(1, 20), purity: '22K' }] },
      snapshot,
      config,
    );
    // 1 g @ 9530 with 10%, plus 1 g @ 9530 with 20%
    expect(result.price_breakup).toMatchObject({ making: 2859 });
  });
});

describe('product labour type', () => {
  it('FIXED on a metal row takes the typed Rs amount, not the metal %', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      { id: 'p5', sku: 'FX-1', components: [{ ...gold(6.16, 21), labour_type: 'FIXED', labour_amount: 5000 }] },
      snapshot,
      config,
    );
    expect(result.price_breakup).toMatchObject({ gold: 58705, making: 5000, subtotal: 63705 });
  });

  it('PERCENT on a diamond row takes the % of the diamond value', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      {
        id: 'p6',
        sku: 'DR-2',
        components: [gold(5, 0), { component_type: 'DIAMOND', material: 'DIAMOND', weight: 0.35, labour_type: 'PERCENT', percentage_charge: 10, labour_amount: 500 }],
      },
      snapshot,
      config,
    );
    // 0.35 ct @ 1000 = 350, 10% of that = 35; the typed 500 is not used
    expect(result.price_breakup).toMatchObject({ diamond: 350, making: 35 });
  });

  it('PERCENT on a stone row takes the % of the stone amount', async () => {
    const result = await engineWith().computeProductBreakupFromData(
      {
        id: 'p7',
        sku: 'ST-1',
        components: [gold(5, 0), { component_type: 'STONE', fixed_charge: 110, labour_type: 'PERCENT', percentage_charge: 50 }],
      },
      snapshot,
      config,
    );
    expect(result.price_breakup).toMatchObject({ stone: 110, making: 55 });
  });

  it('changes % labour with the Live Rate and never changes Fixed labour', async () => {
    const row = { component_type: 'METAL', material: 'GOLD', purity: '18K', weight: 6.16, weight_unit: 'GM' };
    const other = { component_type: 'STONE', fixed_charge: 110 };
    const priceAt = async (rate: number, labour: object) =>
      (await engineWith(rate).computeProductBreakupFromData({ id: 'p', sku: 'GC18-512', components: [{ ...row, ...labour }, other] }, snapshot, config)).price_breakup;
    const percent = { labour_type: 'PERCENT' as const, percentage_charge: 21 };
    const fixed = { labour_type: 'FIXED' as const, labour_amount: 12328 };

    expect(await priceAt(9530, percent)).toMatchObject({ gold: 58705, making: 12328, gst: 2134, total: 73277 });
    expect(await priceAt(9530, fixed)).toMatchObject({ gold: 58705, making: 12328, gst: 2134, total: 73277 });
    expect(await priceAt(10000, percent)).toMatchObject({ gold: 61600, making: 12936 });
    expect(await priceAt(10000, fixed)).toMatchObject({ gold: 61600, making: 12328 });
  });
});
