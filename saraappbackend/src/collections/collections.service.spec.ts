import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CollectionsService } from './collections.service';

describe('CollectionsService website refresh', () => {
  const refresh = vi.fn().mockResolvedValue(undefined);
  let prisma: { collection: Record<string, ReturnType<typeof vi.fn>> };
  let service: CollectionsService;

  beforeEach(() => {
    refresh.mockClear();
    prisma = {
      collection: {
        findUnique: vi.fn().mockResolvedValue({ id: 'c1', name: 'Bridal', slug: 'bridal' }),
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }) => ({ id: 'new', ...data })),
        update: vi.fn(async ({ data }) => ({ id: 'c1', ...data })),
      },
    };
    service = new CollectionsService(prisma as never, { refresh } as never);
  });

  it('refreshes after a collection is added', async () => {
    prisma.collection.findUnique.mockResolvedValue(null);
    await expect(service.create({ name: 'Royal Heritage' })).resolves.toMatchObject({ slug: 'royal-heritage' });
    expect(refresh).toHaveBeenCalledWith(['collections']);
  });

  it('refreshes after a collection is edited', async () => {
    await service.update('c1', { name: 'Bridal 2027' });
    expect(refresh).toHaveBeenCalledWith(['collections']);
  });

  it('hides a deleted collection and refreshes', async () => {
    await expect(service.remove('c1')).resolves.toMatchObject({ status: 'INACTIVE' });
    expect(refresh).toHaveBeenCalledWith(['collections']);
  });

  it('does not refresh when nothing was saved', async () => {
    await expect(service.create({ name: 'Bridal' })).rejects.toBeInstanceOf(ConflictException);
    prisma.collection.findUnique.mockResolvedValue(null);
    await expect(service.remove('missing')).rejects.toBeInstanceOf(NotFoundException);
    expect(refresh).not.toHaveBeenCalled();
  });
});
