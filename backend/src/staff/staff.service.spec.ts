import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role, RoundingMode } from '@prisma/client';
import { StaffService } from './staff.service';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { MakingChargeType } from './dto/create-quotation.dto';

describe('StaffService (Unified Quotation Pricing)', () => {
  let service: StaffService;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      metalRate: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'rate-22k',
            material: 'GOLD',
            purity: '22K',
            rate: 7350,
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
          default_gst_rate: 5,
          rounding_mode: RoundingMode.ROUND_UP,
          default_making_charge_pct: 14,
          cashier_max_discount_pct: 5,
          allow_manual_rate_override: false,
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        PricingEngineService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
  });

  it('uses live MetalRate and branch BillingConfig for quotations and blocks manual rate override for Sales Exec when disabled', async () => {
    const res = await service.calculateQuotation(
      {
        branch_id: 'br-1',
        customer_name: 'Ramesh Patel',
        customer_phone: '9898012345',
        product_name: '22K Bridal Haar',
        material: 'GOLD',
        purity: '22K',
        weight_gm: 10,
        rate_per_gram: 6000, // should be overridden to live 7350 since allow_manual_rate_override=false
        making_charge_type: MakingChargeType.PERCENT,
      },
      'Sales Exec',
      Role.SALES_EXECUTIVE,
    );

    expect(res.success).toBe(true);
    expect(res.data.product.ratePerGram).toBe(7350);
    // Metal: 73500, Making (14% default): 10290, Subtotal: 83790, GST 5%: 4190, Total: 87980
    expect(res.data.breakup.goldValue).toBe(73500);
    expect(res.data.breakup.makingCharge).toBe(10290);
    expect(res.data.breakup.gstRate).toBe('5%');
    expect(res.data.breakup.gstAmount).toBe(4190);
    expect(res.data.breakup.finalPayableTotal).toBe(87980);
  });
});
