import { Test, TestingModule } from '@nestjs/testing';
import { PricingEngineService } from './pricing-engine.service';
import { PrismaService } from '../prisma/prisma.service';
import { describe, it, beforeEach, expect, vi } from 'vitest';

describe('PricingEngineService', () => {
  let service: PricingEngineService;
  let prisma: PrismaService;

  beforeEach(async () => {
    // Mock Prisma Service
    const prismaServiceMock = {
      product: {
        findUnique: vi.fn(),
      },
      metalRate: {
        findFirst: vi.fn(),
      },
      productComponent: {
        findMany: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PricingEngineService,
        { provide: PrismaService, useValue: prismaServiceMock },
      ],
    }).compile();

    service = module.get<PricingEngineService>(PricingEngineService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should calculate price breakup for a Gold + Diamond product', async () => {
    // 1. Mock the product and its components
    const mockProduct = {
      id: 'prod-123',
      sku: 'RG001',
      components: [
        {
          component_type: 'METAL',
          material: 'GOLD',
          purity: '22K',
          weight: 5.25,
        },
        {
          component_type: 'DIAMOND',
          material: 'DIAMOND',
          weight: 0.35,
        },
        {
          component_type: 'MAKING',
          fixed_charge: 0,
          percentage_charge: 10, // 10% making charge on metal value
        },
        {
          component_type: 'STONE',
          fixed_charge: 2000,
        }
      ]
    };

    (prisma.product.findUnique as any).mockResolvedValue(mockProduct);

    // 2. Mock the active rates
    (prisma.metalRate.findFirst as any).mockImplementation(({ where }: { where: { material: string } }) => {
      if (where.material === 'GOLD') {
        return Promise.resolve({ rate: 7100 });
      }
      if (where.material === 'DIAMOND') {
        return Promise.resolve({ rate: 50000 }); // per carat
      }
      return Promise.resolve(null);
    });

    // 3. Execute
    const result = await service.calculatePriceBreakup('prod-123');

    // 4. Assert
    // Metal Value: 5.25 * 7100 = 37275
    // Diamond Value: 0.35 * 50000 = 17500
    // Making Charge: 10% of 37275 = 3727.5
    // Stone Charge: 2000
    // Subtotal: 37275 + 17500 + 3727.5 + 2000 = 60502.5
    // GST (3%): 1815.075
    // Total: 62317.575 (rounded to 62318)

    expect(result.sku).toBe('RG001');
    expect(result.price_breakup.gold).toBe(37275);
    expect(result.price_breakup.diamond).toBe(17500);
    expect(result.price_breakup.making).toBe(3728);
    expect(result.price_breakup.stone).toBe(2000);
    expect(result.price_breakup.subtotal).toBe(60503);
    expect(result.price_breakup.gst).toBe(1815);
    expect(result.price).toBe(62318);
  });

  it('normalizes 10G metal rates, MG weights, PurityMaster derivation, and branch BillingConfig', async () => {
    const richPrisma = {
      product: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'prod-14k',
          sku: 'ERG-14K',
          components: [
            {
              component_type: 'METAL',
              material: 'GOLD',
              purity: '14K',
              weight: 2500,
              weight_unit: 'MG',
            },
            {
              component_type: 'MAKING',
              percentage_charge: 10,
            },
          ],
        }),
        findMany: vi.fn(),
      },
      metalRate: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'r-24k',
            material: 'GOLD',
            purity: '24K',
            rate: 100000,
            unit: '10G',
            currency: 'INR',
            effective_from: new Date(),
          },
        ]),
        findFirst: vi.fn(),
      },
      purityMaster: {
        findMany: vi.fn().mockResolvedValue([
          { material: 'GOLD', purity: '24K', fineness_pct: 100 },
          { material: 'GOLD', purity: '14K', fineness_pct: 58.5 },
        ]),
      },
      billingConfig: {
        findFirst: vi.fn().mockResolvedValue({
          branch_id: 'br-1',
          default_gst_rate: 5,
          rounding_mode: 'ROUND_UP',
          default_making_charge_pct: 14,
          cashier_max_discount_pct: 5,
          allow_manual_rate_override: false,
        }),
      },
      productComponent: { findMany: vi.fn() },
    };

    const richService = new PricingEngineService(richPrisma as any);
    const result = await richService.calculatePriceBreakup('prod-14k', { branchId: 'br-1' });

    // 24K rate: 100000 / 10G = 10000/gm -> 14K derived: 5850/gm * 2.5g = 14625
    // Making 10%: 1462.5 -> Subtotal: 16087.5 -> GST 5%: 804.375 -> Raw: 16891.875 -> ROUND_UP: 16892
    expect(result.price_breakup.gold).toBe(14625);
    expect(result.price_breakup.making).toBe(1463);
    expect(result.gst_rate).toBe(5);
    expect(result.price).toBe(16892);
  });

  it('ignores a rate typed by a Cashier and accepts one typed by a Manager', async () => {
    const policyPrisma = {
      metalRate: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'r-22k',
            material: 'GOLD',
            purity: '22K',
            rate: 7400,
            unit: 'GM',
            currency: 'INR',
            effective_from: new Date(),
          },
        ]),
      },
      purityMaster: { findMany: vi.fn().mockResolvedValue([]) },
      billingConfig: {
        findFirst: vi.fn().mockResolvedValue({
          branch_id: 'br-1',
          default_gst_rate: 3,
          rounding_mode: 'NEAREST_RUPEE',
          default_making_charge_pct: 12,
          cashier_max_discount_pct: 5,
          allow_manual_rate_override: true,
        }),
      },
    };

    const policyService = new PricingEngineService(policyPrisma as any);

    const cashierResult = await policyService.computeLineItemsPricing(
      [{ material: 'GOLD', purity: '22K', net_weight_gm: 10, rate_per_gm: 6500, applyDefaultMakingCharge: true }],
      { branchId: 'br-1', actorRole: 'CASHIER', enforceManualOverridePolicy: true },
    );
    expect(cashierResult.items[0].rate_per_gm).toBe(7400);
    expect(cashierResult.items[0].rate_source).toBe('LIVE_RATE');
    expect(cashierResult.items[0].making_charge_percent).toBe(12);

    const managerResult = await policyService.computeLineItemsPricing(
      [{ material: 'GOLD', purity: '22K', net_weight_gm: 10, rate_per_gm: 6500, applyDefaultMakingCharge: true }],
      { branchId: 'br-1', actorRole: 'MANAGER', enforceManualOverridePolicy: true },
    );
    expect(managerResult.items[0].rate_per_gm).toBe(6500);
    expect(managerResult.items[0].rate_source).toBe('MANUAL_OVERRIDE');
  });

  it('calculates piece price breakup using verified piece net weight and branch policy', async () => {
    const piecePrisma = {
      jewelleryPiece: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'pc-99',
          piece_code: 'PC-099',
          barcode: 'SG-2026-000099',
          item_name: '22K Antique Bangle',
          material: 'GOLD',
          purity: '22K',
          gross_weight_gm: 12.2,
          net_gold_weight_gm: 11.5,
          stone_weight_gm: 0.7,
          diamond_weight_ct: 0,
          actual_gross_weight_gm: 12.0,
          actual_net_weight_gm: 11.3,
          current_branch_id: 'br-wag',
          product_id: 'prod-1',
        }),
      },
      metalRate: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'r-22k',
            material: 'GOLD',
            purity: '22K',
            rate: 7200,
            unit: 'GM',
            currency: 'INR',
            effective_from: new Date(),
          },
        ]),
      },
      purityMaster: { findMany: vi.fn().mockResolvedValue([]) },
      billingConfig: {
        findFirst: vi.fn().mockResolvedValue({
          branch_id: 'br-wag',
          default_gst_rate: 3,
          rounding_mode: 'NEAREST_RUPEE',
          default_making_charge_pct: 12,
          cashier_max_discount_pct: 5,
          allow_manual_rate_override: true,
        }),
      },
    };

    const pieceService = new PricingEngineService(piecePrisma as any);
    const preview = await pieceService.calculatePiecePriceBreakup('pc-99');

    expect(preview.piece.net_weight_gm).toBe(11.3);
    expect(preview.line.rate_per_gm).toBe(7200);
    expect(preview.subtotal).toBe(81360);
    expect(preview.makingChargesTotal).toBe(9763);
    expect(preview.gstTotal).toBe(2734);
    expect(preview.grossBillTotal).toBe(93857);
  });

  it('enriches catalog products in batch and recalculates affected products without N+1 queries', async () => {
    const batchPrisma = {
      productComponent: {
        findMany: vi.fn().mockResolvedValue([{ product_id: 'p1' }, { product_id: 'p2' }]),
      },
      product: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'p1',
            sku: 'SKU-1',
            components: [{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 2 }],
          },
          {
            id: 'p2',
            sku: 'SKU-2',
            components: [{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4 }],
          },
        ]),
      },
      metalRate: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'r-22k',
            material: 'GOLD',
            purity: '22K',
            rate: 7000,
            unit: 'GM',
            currency: 'INR',
            effective_from: new Date(),
          },
        ]),
      },
      purityMaster: { findMany: vi.fn().mockResolvedValue([]) },
      billingConfig: { findFirst: vi.fn().mockResolvedValue(null) },
    };

    const batchService = new PricingEngineService(batchPrisma as any);
    const enriched = await batchService.enrichProductsWithPricing([
      { id: 'p1', sku: 'SKU-1', components: [{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 2 }] },
      { id: 'p2', sku: 'SKU-2', components: [{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4 }] },
    ]);

    expect(batchPrisma.metalRate.findMany).toHaveBeenCalledTimes(1);
    // No making charge on the product: the default 12% applies, exactly as on the bill
    expect(enriched[0].price).toBe(16150);
    expect(enriched[1].price).toBe(32301);

    const recalc = await batchService.recalculateAffectedProducts('GOLD', '22K');
    expect(recalc.updated_count).toBe(2);
  });

  it('enrichProductsWithPricing also gives the rate per gram of the metal, for the product Excel', async () => {
    const service = new PricingEngineService({
      metalRate: {
        findMany: vi.fn().mockResolvedValue([{ id: 'r', material: 'GOLD', purity: '22K', rate: 7000, unit: 'GM', currency: 'INR', effective_from: new Date() }]),
      },
      purityMaster: { findMany: vi.fn().mockResolvedValue([]) },
      billingConfig: { findFirst: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService);
    const [enriched] = await service.enrichProductsWithPricing([
      { id: 'p1', sku: 'SKU-1', components: [{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 2 }] },
    ]);
    expect(enriched.metal_rate).toBe(7000);
  });

  describe('when a Live Rate is 0 (not in use)', () => {
    const zeroService = new PricingEngineService({
      metalRate: {
        findMany: vi.fn().mockResolvedValue([
          { id: '1', material: 'GOLD', purity: '14K', rate: 0, unit: '10GM', currency: 'INR', effective_from: new Date() },
          { id: '2', material: 'GOLD', purity: '22K', rate: 115700, unit: '10GM', currency: 'INR', effective_from: new Date() },
        ]),
      },
    } as unknown as PrismaService);
    const line = { material: 'GOLD', purity: '14K', net_weight_gm: 5, making_charge: 2000 };

    it('stops a bill or quotation, even with a typed rate', async () => {
      const bill = { enforceManualOverridePolicy: true };
      await expect(zeroService.computeLineItemsPricing([line], bill)).rejects.toThrow('Gold 14K price is not set. Please set the price first');
      await expect(zeroService.computeLineItemsPricing([{ ...line, rate_per_gm: 7000 }], bill)).rejects.toThrow('set the price first');
      await expect(zeroService.computeLineItemsPricing([{ ...line, purity: '22K' }], bill)).resolves.toMatchObject({ subtotal: 57850 });
    });

    it('gives a product no price instead of only its charges', async () => {
      const components = [
        { component_type: 'METAL', material: 'GOLD', purity: '14K', weight: 5 },
        { component_type: 'MAKING', fixed_charge: 2000 },
        { component_type: 'STONE', fixed_charge: 500 },
      ];
      const result = await zeroService.previewProductComponents({ components });
      expect(result.price).toBe(0);
      expect(result.price_breakup.making).toBe(0);
      expect(result.rate_missing).toContain('Gold 14K price is not set');
    });

    it('asks for the price before a product is saved', async () => {
      await expect(zeroService.assertRatesSet([{ material: 'GOLD', purity: '14K' }])).rejects.toThrow('set the price first');
      await expect(zeroService.assertRatesSet([{ material: 'GOLD', purity: '22K' }])).resolves.toBeUndefined();
    });
  });
});
