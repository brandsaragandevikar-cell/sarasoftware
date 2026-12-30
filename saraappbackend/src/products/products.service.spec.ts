import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { ProductsService } from './products.service';
import { ImageStorageService } from '../storage/image-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PieceStatus, Role, Status } from '@prisma/client';

describe('ProductsService', () => {
  let service: ProductsService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      product: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      jewelleryPiece: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const prismaMock = {
      product: {
        create: vi.fn(),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        deleteMany: vi.fn(),
        count: vi.fn(),
      },
      productComponent: {
        deleteMany: vi.fn(),
      },
      productImage: {
        deleteMany: vi.fn(),
      },
      productBranch: {
        deleteMany: vi.fn(),
      },
      productRecommendation: {
        deleteMany: vi.fn(),
        create: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
      },
      jewelleryPiece: {
        findMany: vi.fn().mockResolvedValue([]),
      },
      categoryRecommendationRule: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      websiteSettings: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      $transaction: vi.fn(async (arg: any) => (typeof arg === 'function' ? arg(txMock) : [])),
      __tx: txMock,
    };

    const pricingEngineMock = {
      assertRatesSet: vi.fn().mockResolvedValue(undefined),
      calculatePriceBreakup: vi.fn(),
      invalidateCache: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: ImageStorageService, useValue: { save: vi.fn() } },
        { provide: PrismaService, useValue: prismaMock },
        { provide: PricingEngineService, useValue: pricingEngineMock },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return paginated list of products in findAll', async () => {
    const mockProducts = [
      { id: 'p1', name: 'Ring 1', sku: 'RG001' },
      { id: 'p2', name: 'Ring 2', sku: 'RG002' },
    ];

    prisma.product.count.mockResolvedValue(2);
    prisma.product.findMany.mockResolvedValue(mockProducts);

    const result = await service.findAll({ page: 1, limit: 10 });

    expect(result.data).toEqual(mockProducts);
    expect(result.meta.total).toBe(2);
    expect(result.meta.page).toBe(1);
    expect(result.meta.limit).toBe(10);
    expect(result.meta.totalPages).toBe(1);
  });

  it.each(['newest', 'featured', 'name_asc', 'price_asc', 'price_desc'])(
    'gives products that are equal in the order "%s" a fixed place, so that no page misses or repeats one',
    async (sort) => {
      prisma.product.count.mockResolvedValue(0);
      prisma.product.findMany.mockResolvedValue([]);

      await service.findAll({ page: 2, limit: 10, sort: sort as any });

      expect(prisma.product.findMany.mock.lastCall[0].orderBy.at(-1)).toEqual({ id: 'asc' });
    },
  );

  it('should throw NotFoundException if product is not found in findOne', async () => {
    prisma.product.findUnique.mockResolvedValue(null);

    await expect(service.findOne('non-existent')).rejects.toThrow(NotFoundException);
  });

  it('deletes all chosen products with one command, however many there are', async () => {
    const ids = Array.from({ length: 500 }, (_, i) => `p${i}`);
    prisma.product.deleteMany.mockResolvedValue({ count: 500 });

    expect(await service.removeMany(ids)).toEqual({ deleted: 500 });
    expect(prisma.product.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.product.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ids } } });
  });

  it('should remove product and related records', async () => {
    const existing = { id: 'p1', name: 'Ring 1', is_deleted: false, status: Status.ACTIVE };
    prisma.product.findUnique.mockResolvedValue(existing);
    prisma.$transaction.mockResolvedValue([
      { count: 0 },
      { count: 0 },
      { count: 0 },
      existing,
    ]);

    const result = await service.remove('p1');

    expect(prisma.$transaction).toHaveBeenCalled();
    expect(result[3]).toEqual(existing);
  });

  it('sorts products by live calculated price when sort=price_asc or price_desc', async () => {
    const mockProducts = [
      { id: 'p-expensive', name: 'Heavy Haar', sku: 'HH1', components: [] },
      { id: 'p-cheap', name: 'Light Ring', sku: 'LR1', components: [] },
    ];
    prisma.product.findMany.mockResolvedValue(mockProducts);

    const enrichFn = vi.fn().mockResolvedValue([
      { ...mockProducts[0], price: 95000, gst_rate: 3 },
      { ...mockProducts[1], price: 15000, gst_rate: 3 },
    ]);
    (service as any).pricingEngine.enrichProductsWithPricing = enrichFn;

    const asc = await service.findAll({ page: 1, limit: 10, sort: 'price_asc' as any });
    expect(asc.data.map((p: any) => p.id)).toEqual(['p-cheap', 'p-expensive']);

    const desc = await service.findAll({ page: 1, limit: 10, sort: 'price_desc' as any });
    expect(desc.data.map((p: any) => p.id)).toEqual(['p-expensive', 'p-cheap']);
  });

  it('lists only ACTIVE products the admin put on the website when publicOnly is true', async () => {
    prisma.product.count.mockResolvedValue(1);
    prisma.product.findMany.mockResolvedValue([{ id: 'p-active', name: 'Ring', status: Status.ACTIVE }]);

    await service.findAll({ page: 1, limit: 10 }, { publicOnly: true });

    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          AND: expect.arrayContaining([expect.objectContaining({ status: Status.ACTIVE, on_website_app: true })]),
        }),
      }),
    );
  });

  it('requires category_id and marks linked pieces catalog-ready when publishing for dispatch', async () => {
    prisma.product.findUnique.mockResolvedValueOnce({
      id: 'prod-draft',
      sku: 'SG-2026-000001',
      name: '22K Pendant',
      category_id: null,
      images: [],
      components: [],
      recommendations: [],
      jewelleryPieces: [],
    });

    await expect(
      service.publishForDispatch('prod-draft', { userId: 'pm-1', role: Role.PRODUCT_MANAGER }),
    ).rejects.toThrow(BadRequestException);

    prisma.product.findUnique.mockResolvedValueOnce({
      id: 'prod-ready',
      sku: 'SG-2026-000001',
      name: '22K Pendant',
      category_id: 'cat-pendant',
      collection_id: 'col-bridal',
      category: { id: 'cat-pendant', name: 'Pendants' },
      images: [{ image_url: '/uploads/p1.jpg', sort_order: 0, is_primary: true }],
      components: [],
      recommendations: [],
      jewelleryPieces: [
        {
          id: 'pc-1',
          piece_code: 'PC-1',
          barcode: 'SG-2026-000001',
          current_status: PieceStatus.MAIN_BARCODE,
          purchase_inward_line_id: 'line-1',
        },
      ],
    });
    prisma.__tx.product.update.mockResolvedValue({
      id: 'prod-ready',
      sku: 'SG-2026-000001',
      name: '22K Pendant',
      status: Status.ACTIVE,
      category_id: 'cat-pendant',
      jewelleryPieces: [{ id: 'pc-1', is_catalog_ready: true }],
    });

    const pub = await service.publishForDispatch('prod-ready', {
      userId: 'pm-1',
      role: Role.PRODUCT_MANAGER,
    });

    expect(pub.success).toBe(true);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: expect.objectContaining({
        is_catalog_ready: true,
        catalog_ready_by_id: 'pm-1',
        category_id: 'cat-pendant',
      }),
    });
  });

  it('prioritizes per-product recommendations before category fallback rules', async () => {
    prisma.product.findFirst.mockResolvedValue({
      id: 'prod-1',
      sku: 'SG-1',
      category_id: 'cat-1',
      collection_id: null,
      status: Status.ACTIVE,
    });
    prisma.productRecommendation.findMany.mockResolvedValue([
      {
        recommended_product: {
          id: 'prod-rec-1',
          sku: 'SG-2',
          name: 'Matching Earrings',
          status: Status.ACTIVE,
        },
      },
    ]);
    prisma.product.findMany.mockResolvedValue([]);

    const recs = await service.getRecommendations('prod-1');
    expect(recs).toHaveLength(1);
    expect(recs[0].id).toBe('prod-rec-1');
  });
});
