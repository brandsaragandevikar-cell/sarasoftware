import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { App } from 'supertest/types';
import { Role, RoundingMode, Status } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

describe('Unified Pricing Engine (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  let ratesStore: Array<{
    id: string;
    material: string;
    purity: string;
    rate: number;
    unit: string;
    currency: string;
    is_active: boolean;
    effective_from: Date;
    created_by: string;
  }>;
  let billingConfigStore: Array<{
    id: string;
    branch_id: string | null;
    default_gst_rate: number;
    rounding_mode: RoundingMode;
    default_making_charge_pct: number;
    cashier_max_discount_pct: number;
    allow_manual_rate_override: boolean;
    require_customer_phone: boolean;
    require_supervisor_for_reversal: boolean;
    reversal_window_days: number;
    whatsapp_enabled: boolean;
    updated_by_id?: string;
    created_at: Date;
  }>;
  let productStore: Array<{
    id: string;
    sku: string;
    name: string;
    slug: string;
    status: Status;
    is_featured: boolean;
    is_deleted: boolean;
    components: Array<{
      component_type: string;
      material?: string;
      purity?: string;
      weight?: number;
      weight_unit?: string;
      percentage_charge?: number;
      fixed_charge?: number;
    }>;
    images: unknown[];
    category: { id: string; name: string } | null;
    collection: { id: string; name: string } | null;
    branches: unknown[];
  }>;
  let pieceStore: Array<{
    id: string;
    piece_code: string;
    barcode: string;
    item_name: string;
    material: string;
    purity: string;
    gross_weight_gm: number;
    net_gold_weight_gm: number;
    stone_weight_gm: number;
    diamond_weight_ct: number;
    actual_gross_weight_gm: number | null;
    actual_net_weight_gm: number | null;
    current_branch_id: string;
    product_id: string | null;
  }>;

  const signToken = (role: Role, userId = 'user-1') =>
    jwtService.sign({
      sub: userId,
      email: `${role.toLowerCase()}@sara.com`,
      role,
    });

  beforeEach(async () => {
    ratesStore = [
      {
        id: 'rate-gold-22k',
        material: 'GOLD',
        purity: '22K',
        rate: 7200,
        unit: 'GM',
        currency: 'INR',
        is_active: true,
        effective_from: new Date(),
        created_by: 'admin-1',
      },
      {
        id: 'rate-gold-24k',
        material: 'GOLD',
        purity: '24K',
        rate: 78500,
        unit: '10G',
        currency: 'INR',
        is_active: true,
        effective_from: new Date(),
        created_by: 'admin-1',
      },
    ];

    billingConfigStore = [
      {
        id: 'cfg-global',
        branch_id: null,
        default_gst_rate: 3,
        rounding_mode: RoundingMode.NEAREST_RUPEE,
        default_making_charge_pct: 12,
        cashier_max_discount_pct: 5,
        allow_manual_rate_override: true,
        require_customer_phone: true,
        require_supervisor_for_reversal: true,
        reversal_window_days: 30,
        whatsapp_enabled: true,
        created_at: new Date(),
      },
    ];

    productStore = [
      {
        id: 'prod-1',
        sku: 'RG-22K-01',
        name: '22K Peacock Ring',
        slug: '22k-peacock-ring',
        status: Status.ACTIVE,
        is_featured: true,
        is_deleted: false,
        components: [
          {
            component_type: 'METAL',
            material: 'GOLD',
            purity: '22K',
            weight: 10,
            weight_unit: 'GM',
          },
          {
            component_type: 'MAKING',
            percentage_charge: 10,
          },
        ],
        images: [],
        category: { id: 'cat-1', name: 'Rings' },
        collection: { id: 'col-1', name: 'Bridal' },
        branches: [],
      },
      {
        id: 'prod-2',
        sku: 'CN-24K-01',
        name: '24K Gold Coin',
        slug: '24k-gold-coin',
        status: Status.ACTIVE,
        is_featured: false,
        is_deleted: false,
        components: [
          {
            component_type: 'METAL',
            material: 'GOLD',
            purity: '24K',
            weight: 5,
            weight_unit: 'GM',
          },
        ],
        images: [],
        category: { id: 'cat-2', name: 'Coins' },
        collection: null,
        branches: [],
      },
    ];

    pieceStore = [
      {
        id: 'pc-1',
        piece_code: 'PC-001',
        barcode: 'SG-2026-000001',
        item_name: '22K Bridal Necklace',
        material: 'GOLD',
        purity: '22K',
        gross_weight_gm: 10.5,
        net_gold_weight_gm: 10,
        stone_weight_gm: 0.5,
        diamond_weight_ct: 0,
        actual_gross_weight_gm: 10.4,
        actual_net_weight_gm: 10,
        current_branch_id: 'br-1',
        product_id: 'prod-1',
      },
    ];

    const prismaStub = {
      $connect: vi.fn(),
      $disconnect: vi.fn(),
      user: {
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => ({
          id: where.id,
          name: 'Test Staff',
          email: 'staff@sara.com',
          role: ({ 'cs-1': Role.CASHIER, 'se-1': Role.SALES_EXECUTIVE } as Record<string, Role>)[where.id] ?? Role.ADMIN,
          status: Status.ACTIVE,
        })),
      },
      customer: {
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) => ({
          id: where.id,
          phone: '9898012345',
          full_name: 'Test Customer',
          status: Status.ACTIVE,
        })),
      },
      websiteSettings: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      metalRate: {
        findMany: vi.fn().mockImplementation(async () => ratesStore.filter((r) => r.is_active)),
        findFirst: vi.fn().mockImplementation(async ({ where }: { where: { material?: string; purity?: string } }) =>
          ratesStore.find(
            (r) =>
              r.is_active &&
              (!where?.material || r.material.toUpperCase() === String(where.material).toUpperCase()) &&
              (!where?.purity || r.purity.toUpperCase() === String(where.purity).toUpperCase()),
          ) ?? null,
        ),
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) =>
          ratesStore.find((r) => r.id === where.id) ?? null,
        ),
        update: vi.fn().mockImplementation(async ({ where, data }: { where: { id: string }; data: { rate: number; effective_from: Date } }) => {
          const item = ratesStore.find((r) => r.id === where.id);
          if (!item) return null;
          item.rate = data.rate;
          item.effective_from = data.effective_from;
          return item;
        }),
      },
      priceHistory: {
        create: vi.fn().mockResolvedValue({}),
      },
      purityMaster: {
        findMany: vi.fn().mockResolvedValue([
          { material: 'GOLD', purity: '24K', fineness_pct: 99.9, status: Status.ACTIVE },
          { material: 'GOLD', purity: '22K', fineness_pct: 91.6, status: Status.ACTIVE },
        ]),
      },
      billingConfig: {
        findFirst: vi.fn().mockImplementation(async ({ where }: { where?: { branch_id?: string | null } }) => {
          const branchId = where?.branch_id ?? null;
          return billingConfigStore.find((c) => c.branch_id === branchId) ?? null;
        }),
        findMany: vi.fn().mockImplementation(async () => billingConfigStore),
        create: vi.fn().mockImplementation(async ({ data }: { data: (typeof billingConfigStore)[number] }) => {
          const created = { ...data, id: `cfg-${billingConfigStore.length + 1}`, created_at: new Date() };
          billingConfigStore.push(created);
          return created;
        }),
        update: vi.fn().mockImplementation(async ({ where, data }: { where: { id: string }; data: Partial<(typeof billingConfigStore)[number]> }) => {
          const cfg = billingConfigStore.find((c) => c.id === where.id);
          if (cfg) Object.assign(cfg, data);
          return cfg;
        }),
      },
      product: {
        count: vi.fn().mockImplementation(async () => productStore.length),
        findMany: vi.fn().mockImplementation(async () => productStore),
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) =>
          productStore.find((p) => p.id === where.id) ?? null,
        ),
        findFirst: vi.fn().mockImplementation(async () => productStore[0]),
      },
      productComponent: {
        findMany: vi.fn().mockResolvedValue([{ product_id: 'prod-1' }]),
      },
      jewelleryPiece: {
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) =>
          pieceStore.find((p) => p.id === where.id) ?? null,
        ),
        findMany: vi.fn().mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) =>
          pieceStore.filter((p) => where.id.in.includes(p.id)),
        ),
      },
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
  });

  afterEach(async () => {
    await app.close();
  });

  // Changes of rates, GST and making need approval; src/pricing-engine/pricing-db.spec.ts tests them on a real database.
  it('serves the same live price in the catalog, piece preview, quotations and product preview', async () => {
    const adminToken = signToken(Role.ADMIN, 'admin-1');
    const cashierToken = signToken(Role.CASHIER, 'cs-1');
    const salesExecToken = signToken(Role.SALES_EXECUTIVE, 'se-1');

    // 1. Catalog list computes live price (22K: 10g * 7200 = 72000 + 10% making 7200 = 79200 + 3% GST 2376 = 81576)
    const listRes = await request(app.getHttpServer())
      .get('/api/products?sort=price_asc')
      .expect(200);
    expect(listRes.body.success).toBe(true);
    const sortedProducts = listRes.body.data.data;
    expect(sortedProducts[0].sku).toBe('CN-24K-01'); // 5g * 7850/gm = 39250 + default 12% making 4710 (no coin rule) = 43960 + 3% GST = 45279
    expect(sortedProducts[0].price).toBe(45279);
    expect(sortedProducts[1].sku).toBe('RG-22K-01');
    expect(sortedProducts[1].price).toBe(81576);

    // 2. Price breakup endpoint matches catalog price identically
    const breakupRes = await request(app.getHttpServer())
      .get('/api/products/prod-1/price-breakup')
      .expect(200);
    expect(breakupRes.body.data.price).toBe(81576);

    // 3. Piece preview & POST /api/pricing/preview match unified rate & BillingConfig (10g * 7200 + 12% making 8640 + 3% GST 2419 = 83059)
    const pieceRes = await request(app.getHttpServer())
      .get('/api/pricing/pieces/pc-1')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);
    expect(pieceRes.body.data.grossBillTotal).toBe(83059);

    const previewRes = await request(app.getHttpServer())
      .post('/api/pricing/preview')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ items: [{ piece_id: 'pc-1' }] })
      .expect(200);
    expect(previewRes.body.data.grossBillTotal).toBe(83059);

    // 4. Quotation: a rate typed by a Sales Exec does not count, only from a manager and above (6000 -> live 7200)
    const quoteRes = await request(app.getHttpServer())
      .post('/api/staff/quotations')
      .set('Authorization', `Bearer ${salesExecToken}`)
      .send({
        customer_name: 'Ramesh Patel',
        customer_phone: '9898012345',
        product_name: '22K Bridal Necklace',
        material: 'GOLD',
        purity: '22K',
        weight_gm: 10,
        rate_per_gram: 6000,
        making_charge_type: 'PERCENT',
      })
      .expect(201);
    expect(quoteRes.body.data.product.ratePerGram).toBe(7200);
    expect(quoteRes.body.data.breakup.gstRate).toBe('3%');
    // 72000 + 8640 (12%) = 80640 + 3% (2419) = 83059
    expect(quoteRes.body.data.breakup.finalPayableTotal).toBe(83059);

    // 5. ProductForm unsaved component preview uses the same live rate
    const productPreviewRes = await request(app.getHttpServer())
      .post('/api/pricing/product-preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: 'NEW-1',
        components: [
          { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 10, weight_unit: 'GM' },
          { component_type: 'MAKING', percentage_charge: 10 },
        ],
      })
      .expect(200);
    // 72000 + 7200 = 79200 + 3% (2376) = 81576
    expect(productPreviewRes.body.data.price).toBe(81576);
    expect(productPreviewRes.body.data.gst_rate).toBe(3);
  });

  it('rejects unauthorized roles and invalid DTO payloads with ValidationPipe', async () => {
    const customerToken = signToken(Role.CUSTOMER, 'cust-1');
    const cashierToken = signToken(Role.CASHIER, 'cs-1');

    await request(app.getHttpServer())
      .get('/api/pricing/config')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/pricing/preview')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ items: [], unknownField: true })
      .expect(400);
  });
});
