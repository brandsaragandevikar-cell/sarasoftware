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
});
