import { BadRequestException, ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CategoriesService } from './categories.service';
import { BranchesService } from '../branches/branches.service';

describe('Sub-categories (parent_id)', () => {
  let prisma: { category: Record<string, ReturnType<typeof vi.fn>>; categoryRecommendationRule: Record<string, ReturnType<typeof vi.fn>> };
  let service: CategoriesService;

  beforeEach(() => {
    prisma = {
      category: {
        findUnique: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }) => ({ id: 'new', ...data })),
        update: vi.fn(async ({ data }) => ({ id: 'c1', ...data })),
        count: vi.fn().mockResolvedValue(0),
      },
      categoryRecommendationRule: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    service = new CategoriesService(prisma as never);
  });

  it('creates a sub-category under a top-level parent', async () => {
    prisma.category.findUnique.mockImplementation(async ({ where }) =>
      where.slug ? null : { id: 'gold', name: 'Gold', parent_id: null },
    );
    const created = await service.create({ name: 'Gold Rings', parent_id: 'gold' });
    expect(created).toMatchObject({ slug: 'gold-rings', parent_id: 'gold' });
  });

  it('rejects a missing parent', async () => {
    prisma.category.findUnique.mockResolvedValue(null);
    await expect(service.create({ name: 'Rings', parent_id: 'nope' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows only one level (parent must be top-level)', async () => {
    prisma.category.findUnique.mockImplementation(async ({ where }) =>
      where.slug ? null : { id: 'gold-rings', name: 'Gold Rings', parent_id: 'gold' },
    );
    await expect(service.create({ name: 'Bands', parent_id: 'gold-rings' })).rejects.toThrow(/already a sub-category/);
  });

  it('rejects making a category its own parent', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'c1', name: 'Rings', parent_id: null });
    await expect(service.update('c1', { parent_id: 'c1' })).rejects.toThrow(/own parent/);
  });

  it('rejects moving a category that has sub-categories under another', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'p', name: 'Gold', parent_id: null });
    prisma.category.count.mockResolvedValue(3);
    await expect(service.update('c1', { parent_id: 'p' })).rejects.toThrow(/has sub-categories/);
  });

  it('clearing the parent (null) makes it top-level again', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'c1', name: 'Rings', parent_id: 'gold' });
    await service.update('c1', { parent_id: null });
    expect(prisma.category.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { parent_id: null } });
  });

  it('leaves existing behaviour unchanged when parent_id is not sent', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'c1', name: 'Rings', parent_id: null });
    await service.update('c1', { description: 'Updated' });
    expect(prisma.category.count).not.toHaveBeenCalled();
    expect(prisma.category.update).toHaveBeenCalledWith({ where: { id: 'c1' }, data: { description: 'Updated' } });
  });
});

describe('Branch web address (slug)', () => {
  it('rejects a slug already used by another branch', async () => {
    const prisma = {
      branch: {
        findUnique: vi.fn().mockResolvedValue({ id: 'b2', name: 'Akota' }),
        findFirst: vi.fn().mockResolvedValue({ name: 'Alkapuri' }),
        update: vi.fn(),
      },
    };
    const service = new BranchesService(prisma as never);
    await expect(service.update('b2', { slug: 'alkapuri' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.branch.update).not.toHaveBeenCalled();
  });

  it('saves website details when the slug is free', async () => {
    const prisma = {
      branch: {
        findUnique: vi.fn().mockResolvedValue({ id: 'b1', name: 'Alkapuri' }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockResolvedValue({ id: 'b1' }),
      },
    };
    const service = new BranchesService(prisma as never);
    await service.update('b1', { slug: 'alkapuri', opening_hours: 'Mon–Sat 11–8', latitude: 22.31 });
    expect(prisma.branch.update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: { slug: 'alkapuri', opening_hours: 'Mon–Sat 11–8', latitude: 22.31 },
    });
  });
});
