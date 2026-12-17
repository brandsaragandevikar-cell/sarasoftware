import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { RatesService } from './rates.service';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { WebsiteRevalidator } from '../website/website-revalidator.service';
import { NotFoundException } from '@nestjs/common';

describe('RatesService', () => {
  let service: RatesService;
  let prisma: any;
  let pricingEngine: any;
  const revalidator = { refresh: vi.fn().mockResolvedValue(undefined) };

  beforeEach(async () => {
    revalidator.refresh.mockClear();
    const prismaMock = {
      metalRate: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      priceHistory: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      product: { count: vi.fn().mockResolvedValue(0), findMany: vi.fn().mockResolvedValue([]) },
      jewelleryPiece: { count: vi.fn().mockResolvedValue(0) },
    };

    const pricingEngineMock = {
      recalculateAffectedProducts: vi.fn().mockResolvedValue({ updated_count: 5 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RatesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: PricingEngineService, useValue: pricingEngineMock },
        { provide: WebsiteRevalidator, useValue: revalidator },
      ],
    }).compile();

    service = module.get<RatesService>(RatesService);
    prisma = module.get<PrismaService>(PrismaService);
    pricingEngine = module.get<PricingEngineService>(PricingEngineService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create metal rate and log initial history', async () => {
    const mockCreated = {
      id: 'rate-1',
      material: 'GOLD',
      purity: '22K',
      rate: 7100,
      unit: 'GM',
      currency: 'INR',
    };

    prisma.metalRate.create.mockResolvedValue(mockCreated);
    prisma.priceHistory.create.mockResolvedValue({});

    const result = await service.create(
      { material: 'GOLD', purity: '22K', rate: 7100, unit: 'GM' },
      'user-123',
    );

    expect(result).toEqual(mockCreated);
    expect(prisma.metalRate.create).toHaveBeenCalled();
    expect(prisma.priceHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rate_id: 'rate-1',
        new_rate: 7100,
        changed_by: 'user-123',
      }),
    });
    expect(pricingEngine.recalculateAffectedProducts).toHaveBeenCalledWith('GOLD', '22K');
    expect(revalidator.refresh).toHaveBeenCalledWith(['rates']);
  });

  it('should update rate and trigger price recalculation', async () => {
    const oldRate = {
      id: 'rate-1',
      material: 'GOLD',
      purity: '22K',
      rate: 7100,
    };
    const updatedRate = {
      id: 'rate-1',
      material: 'GOLD',
      purity: '22K',
      rate: 7250,
    };

    prisma.metalRate.findUnique.mockResolvedValue(oldRate);
    prisma.metalRate.update.mockResolvedValue(updatedRate);
    prisma.priceHistory.create.mockResolvedValue({});

    const result = await service.updateRate(
      'rate-1',
      { rate: 7250, reason: 'Market fluctuation' },
      'admin-1',
    );

    expect(result.rate).toBe(7250);
    expect(prisma.priceHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rate_id: 'rate-1',
        old_rate: 7100,
        new_rate: 7250,
        reason: 'Market fluctuation',
        changed_by: 'admin-1',
      }),
    });
    expect(pricingEngine.recalculateAffectedProducts).toHaveBeenCalledWith('GOLD', '22K');
    expect(revalidator.refresh).toHaveBeenCalledWith(['rates']);
  });

  it('should throw NotFoundException if rate to update does not exist', async () => {
    prisma.metalRate.findUnique.mockResolvedValue(null);

    await expect(
      service.updateRate('non-existent', { rate: 7250 }, 'admin-1'),
    ).rejects.toThrow(NotFoundException);
  });

  describe('price 0 (not in use)', () => {
    const setZero = (material: string, purity: string) => {
      prisma.metalRate.findUnique.mockResolvedValue({ id: 'r', material, purity, rate: 100 });
      prisma.metalRate.update.mockResolvedValue({ id: 'r', material, purity, rate: 0 });
      return service.updateRate('r', { rate: 0 }, 'admin-1');
    };

    it.each([['GOLD', '24K'], ['GOLD', '22K'], ['GOLD', '18K'], ['SILVER', '92.5'], ['SILVER', '999'], ['PLATINUM', '950']])(
      'refuses 0 for %s %s',
      async (material, purity) => {
        await expect(setZero(material, purity)).rejects.toThrow('price cannot be 0');
        expect(prisma.metalRate.update).not.toHaveBeenCalled();
      },
    );

    it.each(['20K', '14K', '9K'])('saves 0 for %s when no product is available in it', async (purity) => {
      await expect(setZero('GOLD', purity)).resolves.toMatchObject({ rate: 0 });
    });

    it('asks for the price first when a product is available in that purity', async () => {
      prisma.product.count.mockResolvedValue(2);
      await expect(setZero('GOLD', '14K')).rejects.toThrow('2 products are available in Gold 14K');
      expect(prisma.metalRate.update).not.toHaveBeenCalled();
    });

    it('counts imported products, whose purity is only in their text', async () => {
      prisma.product.findMany.mockResolvedValue([{ name: '14K Ring' }, { name: 'Bangles', description: '22 Karat' }]);
      await expect(setZero('GOLD', '14K')).rejects.toThrow('1 product is available in Gold 14K');
      await expect(setZero('GOLD', '9K')).resolves.toMatchObject({ rate: 0 });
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
