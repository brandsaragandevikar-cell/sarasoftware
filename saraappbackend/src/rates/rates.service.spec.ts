import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { RatesService } from './rates.service';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { ProductPriceHistoryService } from '../pricing-engine/product-price-history.service';

describe('RatesService', () => {
  let service: RatesService;
  let prisma: any;

  beforeEach(async () => {
    const prismaMock = {
      metalRate: { findMany: vi.fn(), findUnique: vi.fn() },
      priceHistory: { findFirst: vi.fn().mockResolvedValue(null) },
      rateVersion: { findFirst: vi.fn().mockResolvedValue(null) },
      product: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
      jewelleryPiece: { count: vi.fn().mockResolvedValue(0) },
    };


    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RatesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: PricingEngineService, useValue: {} },
        { provide: ProductPriceHistoryService, useValue: {} },
      ],
    }).compile();

    service = module.get<RatesService>(RatesService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('price 0 (not in use)', () => {
    // The saving itself runs against a real database in pricing-db.spec.ts; here only the rules for 0
    const setZero = (material: string, purity: string) => {
      prisma.metalRate.findUnique.mockResolvedValue({ id: 'r', material, purity, rate: 100, unit: 'GM', is_active: true });
      vi.spyOn(service as any, 'comparisonRate').mockResolvedValue(100);
      return (service as any).planChange({ changes: [{ rate_id: 'r', rate: 0 }] });
    };

    it.each([['GOLD', '24K'], ['GOLD', '22K'], ['GOLD', '18K'], ['SILVER', '92.5'], ['SILVER', '999'], ['PLATINUM', '950']])(
      'refuses 0 for %s %s',
      async (material, purity) => {
        await expect(setZero(material, purity)).rejects.toThrow('price cannot be 0');
      },
    );

    it.each(['20K', '14K', '9K'])('saves 0 for %s when no product is available in it', async (purity) => {
      await expect(setZero('GOLD', purity)).resolves.toMatchObject({ needs_approval: true, changes: [{ new_rate: 0 }] });
    });

    it('asks for the price first when a product is available in that purity', async () => {
      prisma.product.count.mockResolvedValue(2);
      await expect(setZero('GOLD', '14K')).rejects.toThrow('2 products are available in Gold 14K');
    });

    it('counts imported products, whose purity is only in their text', async () => {
      prisma.product.findMany.mockResolvedValue([{ name: '14K Ring' }, { name: 'Bangles', description: '22 Karat' }]);
      await expect(setZero('GOLD', '14K')).rejects.toThrow('1 product is available in Gold 14K');
      await expect(setZero('GOLD', '9K')).resolves.toMatchObject({ needs_approval: true, changes: [{ new_rate: 0 }] });
    });

    it('lists purities priced 0 that have products', async () => {
      prisma.metalRate.findMany.mockResolvedValue([
        { id: 'a', material: 'GOLD', purity: '14K', rate: 0 },
        { id: 'b', material: 'GOLD', purity: '9K', rate: 0 },
        { id: 'c', material: 'DIAMOND', purity: 'VVS-EF', rate: 0 },
      ]);
      prisma.product.findMany.mockResolvedValue([{ name: '14K Ring' }]);
      await expect(service.findMissingPrices()).resolves.toEqual([{ id: 'a', label: 'Gold 14K', products: 1 }]);
    });
  });
});
