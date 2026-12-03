import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { CategoriesService } from './categories.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException } from '@nestjs/common';
import { Status } from '@prisma/client';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prisma: any;

  beforeEach(async () => {
    const prismaMock = {
      category: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      categoryRecommendationRule: {
        findUnique: vi.fn().mockResolvedValue(null),
        upsert: vi.fn(),
      },
      categoryRecommendationTarget: {
        deleteMany: vi.fn(),
        create: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<CategoriesService>(CategoriesService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should create a category with slugified name if slug not provided', async () => {
    prisma.category.findUnique.mockResolvedValue(null);
    const createdCat = { id: 'c1', name: 'Gold Bangles', slug: 'gold-bangles', status: Status.ACTIVE };
    prisma.category.create.mockResolvedValue(createdCat);

    const result = await service.create({ name: 'Gold Bangles' });

    expect(result.slug).toBe('gold-bangles');
    expect(prisma.category.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Gold Bangles',
        slug: 'gold-bangles',
      }),
    });
  });

  it('should throw NotFoundException if category not found in findOne', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(service.findOne('c999')).rejects.toThrow(NotFoundException);
  });

  it('should deactivate category on remove', async () => {
    const existing = { id: 'c1', name: 'Rings', status: Status.ACTIVE };
    prisma.category.findUnique.mockResolvedValue(existing);
    prisma.category.update.mockResolvedValue({ ...existing, status: Status.INACTIVE });

    const result = await service.remove('c1');

    expect(prisma.category.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: { status: Status.INACTIVE },
    });
    expect(result.status).toBe(Status.INACTIVE);
  });
});
