import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PricingEngineController } from './pricing-engine.controller';
import type { PricingEngineService } from './pricing-engine.service';

function createMockContext(
  handlerName: keyof PricingEngineController,
  role: Role,
): ExecutionContext {
  const handler = PricingEngineController.prototype[handlerName];
  return {
    getHandler: () => handler,
    getClass: () => PricingEngineController,
    switchToHttp: () => ({
      getRequest: () => ({ user: { userId: 'u-1', role } }),
    }),
  } as unknown as ExecutionContext;
}

describe('PricingEngineController & RBAC', () => {
  const guard = new RolesGuard(new Reflector());
  let controller: PricingEngineController;
  let serviceMock: {
    getRatesSnapshot: ReturnType<typeof vi.fn>;
    getBranchBillingConfig: ReturnType<typeof vi.fn>;
    previewLineItemsWithPieces: ReturnType<typeof vi.fn>;
    previewProductComponents: ReturnType<typeof vi.fn>;
    calculatePiecePriceBreakup: ReturnType<typeof vi.fn>;
    invalidateCache: ReturnType<typeof vi.fn>;
    recalculateAffectedProducts: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    serviceMock = {
      getRatesSnapshot: vi.fn().mockResolvedValue({ rates: [] }),
      getBranchBillingConfig: vi.fn().mockResolvedValue({ default_gst_rate: 3 }),
      previewLineItemsWithPieces: vi.fn().mockResolvedValue({ grossBillTotal: 1000 }),
      previewProductComponents: vi.fn().mockResolvedValue({ price: 2000 }),
      calculatePiecePriceBreakup: vi.fn().mockResolvedValue({ grossBillTotal: 3000 }),
      invalidateCache: vi.fn(),
      recalculateAffectedProducts: vi.fn().mockResolvedValue({ updated_count: 4 }),
    };
    controller = new PricingEngineController(
      serviceMock as unknown as PricingEngineService,
    );
  });

  it('delegates config, preview, product-preview, piece breakup, and recalculate calls', async () => {
    const req = { user: { userId: 'u-1', role: Role.CASHIER, email: 'c@sara.com' } };

    const cfg = await controller.getPricingConfig('br-1');
    expect(cfg).toEqual({ rates: [], billingConfig: { default_gst_rate: 3 } });
    expect(serviceMock.getBranchBillingConfig).toHaveBeenCalledWith('br-1');

    const linePreview = await controller.previewLineItems(
      { branch_id: 'br-1', discount_percent: 2, items: [{ net_weight_gm: 5 }] },
      req,
    );
    expect(linePreview).toEqual({ grossBillTotal: 1000 });
    expect(serviceMock.previewLineItemsWithPieces).toHaveBeenCalledWith(
      [{ net_weight_gm: 5 }],
      { branchId: 'br-1', overallDiscountPercent: 2, actorRole: Role.CASHIER },
    );

    const productPreview = await controller.previewProductComponents({
      sku: 'RG-1',
      components: [{ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 5 }],
    });
    expect(productPreview).toEqual({ price: 2000 });

    const pieceBreakup = await controller.getPiecePriceBreakup('pc-1', 'br-1', req);
    expect(pieceBreakup).toEqual({ grossBillTotal: 3000 });
    expect(serviceMock.calculatePiecePriceBreakup).toHaveBeenCalledWith('pc-1', {
      branchId: 'br-1',
      actorRole: Role.CASHIER,
    });

    const recalc = await controller.recalculateCatalog({
      material: 'GOLD',
      purity: '22K',
      force_refresh: true,
    });
    expect(serviceMock.invalidateCache).toHaveBeenCalled();
    expect(serviceMock.recalculateAffectedProducts).toHaveBeenCalledWith('GOLD', '22K');
    expect(recalc).toEqual({ updated_count: 4 });
  });

  it('enforces RBAC permissions on pricing endpoints', () => {
    expect(guard.canActivate(createMockContext('getPricingConfig', Role.CASHIER))).toBe(true);
    expect(() => guard.canActivate(createMockContext('getPricingConfig', Role.CUSTOMER))).toThrow(
      ForbiddenException,
    );

    expect(guard.canActivate(createMockContext('previewLineItems', Role.SALES_EXECUTIVE))).toBe(true);
    expect(() =>
      guard.canActivate(createMockContext('previewLineItems', Role.PRODUCT_MANAGER)),
    ).toThrow(ForbiddenException);

    expect(
      guard.canActivate(createMockContext('previewProductComponents', Role.PRODUCT_MANAGER)),
    ).toBe(true);
    expect(() =>
      guard.canActivate(createMockContext('previewProductComponents', Role.CASHIER)),
    ).toThrow(ForbiddenException);

    expect(guard.canActivate(createMockContext('recalculateCatalog', Role.PRICE_MANAGER))).toBe(true);
    expect(() =>
      guard.canActivate(createMockContext('recalculateCatalog', Role.SALES_EXECUTIVE)),
    ).toThrow(ForbiddenException);
  });
});
