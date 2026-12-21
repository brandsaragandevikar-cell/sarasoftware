import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CounterOutwardItemStatus,
  CounterOutwardStatus,
  InvoiceStatus,
  PaymentMode,
  PieceStatus,
  Role,
  RoundingMode,
  Status,
} from '@prisma/client';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineController } from './pricing-engine.controller';
import { PublicProductsController } from '../products/public-products.controller';
import { PricingEngineService } from './pricing-engine.service';
import { MastersController } from '../masters/masters.controller';
import { StaffController } from '../staff/staff.controller';
import { InvoicesController } from '../invoices/invoices.controller';
import { PreviewLinePricingDto } from './dto/pricing-preview.dto';
import { MakingChargeType } from '../staff/dto/create-quotation.dto';

describe('Unified Pricing Engine Integration (AppModule)', () => {
  let moduleRef: TestingModule;
  let pricingController: PricingEngineController;
  let publicProductsController: PublicProductsController;
  let mastersController: MastersController;
  let staffController: StaffController;
  let invoicesController: InvoicesController;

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
  let lastCreatedInvoicePayload: Record<string, unknown> | null = null;

  beforeEach(async () => {
    lastCreatedInvoicePayload = null;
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

    const productStore = [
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
          { component_type: 'MAKING', percentage_charge: 0, fixed_charge: 0 },
        ],
        images: [],
        category: { id: 'cat-2', name: 'Coins' },
        collection: null,
        branches: [],
      },
    ];

    const pieceStore = [
      {
        id: 'pc-1',
        piece_code: 'PC-001',
        barcode: 'SG-2026-000001',
        purchase_inward_line_id: 'line-1',
        item_name: '22K Bridal Necklace',
        material: 'GOLD',
        purity: '22K',
        gross_weight_gm: 10.5,
        net_gold_weight_gm: 10,
        stone_weight_gm: 0.5,
        diamond_weight_ct: 0,
        actual_gross_weight_gm: 10.4,
        actual_net_weight_gm: 10,
        current_status: PieceStatus.PENDING_BILLING,
        current_branch_id: 'br-wag',
        is_blocked_for_billing: false,
        pending_invoice_id: null,
        product_id: 'prod-1',
      },
    ];

    const outwardMock = {
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      branch_id: 'br-wag',
      counter_id: 'ctr-1',
      sales_executive_id: 'se-1',
      billed_invoice_id: null,
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
          piece: pieceStore[0],
        },
      ],
    };

    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      documentSeries: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ prefix: 'INV-WAG', padding: 5 }),
      },
      sellingCounterOutwardVoucher: {
        findUnique: vi.fn().mockResolvedValue(outwardMock),
        update: vi.fn().mockResolvedValue({}),
      },
      sellingCounterOutwardItem: { updateMany: vi.fn().mockResolvedValue({}) },
      jewelleryPiece: {
        findMany: vi.fn().mockResolvedValue(pieceStore),
        update: vi.fn().mockResolvedValue({}),
      },
      jewelleryInvoice: {
        create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
          lastCreatedInvoicePayload = data;
          return {
            id: 'inv-1',
            invoice_number: data.invoice_number,
            purchased_at: new Date(),
            status: data.status ?? InvoiceStatus.PAID,
            is_finalized: true,
            subtotal: data.subtotal,
            making_charges_total: data.making_charges_total,
            stone_charges_total: data.stone_charges_total,
            discount_amount: data.discount_amount,
            gst_amount: data.gst_amount,
            rounding_amount: data.rounding_amount,
            scheme_redeemed_amount: 0,
            total_amount: data.total_amount,
            amount_paid: data.amount_paid,
            balance_due: data.balance_due,
            total_gold_weight_gm: data.total_gold_weight_gm,
            branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
            customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898012345', email: null },
            items: [],
            payments: [],
            reversals: [],
            whatsappDeliveries: [],
          };
        }),
      },
      productBranch: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() },
      stockLedgerEntry: { create: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };

    const prismaStub = {
      $connect: vi.fn(),
      $disconnect: vi.fn(),
      $transaction: vi.fn(async (cb: (tx: typeof txMock) => Promise<unknown>) => cb(txMock)),
      employeeBranch: { findMany: vi.fn().mockResolvedValue([{ branch_id: 'br-wag' }]) },
      branch: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'br-wag',
          code: 'WAG',
          name: 'Waghodia Road',
          status: Status.ACTIVE,
        }),
      },
      customer: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'cust-1',
          full_name: 'Ramesh Patel',
          phone: '+919898012345',
        }),
      },
      sellingCounterOutwardVoucher: { findUnique: vi.fn().mockResolvedValue(outwardMock) },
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
      priceHistory: { create: vi.fn().mockResolvedValue({}) },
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
      websiteSettings: { findUnique: vi.fn().mockResolvedValue(null) },
      product: {
        count: vi.fn().mockResolvedValue(productStore.length),
        findMany: vi.fn().mockResolvedValue(productStore),
        findUnique: vi.fn().mockImplementation(async ({ where }: { where: { id: string } }) =>
          productStore.find((p) => p.id === where.id) ?? null,
        ),
        findFirst: vi.fn().mockResolvedValue(productStore[0]),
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
      jewelleryInvoice: {
        count: vi.fn().mockResolvedValue(0),
      },
      invoicePayment: {
        count: vi.fn().mockResolvedValue(0),
      },
    };

    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaStub)
      .compile();

    pricingController = moduleRef.get(PricingEngineController);
    publicProductsController = moduleRef.get(PublicProductsController);
    mastersController = moduleRef.get(MastersController);
    staffController = moduleRef.get(StaffController);
    invoicesController = moduleRef.get(InvoicesController);
  });

  afterEach(async () => {
    await moduleRef.close();
  });

  it('keeps catalog, previews, quotations, and invoices unified across live rate & BillingConfig changes', async () => {
    const adminReq = { user: { userId: 'admin-1', role: Role.ADMIN, email: 'admin@sara.com', name: 'Admin' } };
    const cashierReq = { user: { userId: 'cs-1', role: Role.CASHIER, email: 'cs@sara.com', name: 'Cashier' } };
    const salesExecReq = { user: { userId: 'se-1', role: Role.SALES_EXECUTIVE, email: 'se@sara.com', name: 'Sales Exec' } };

    // 1. Initial catalog sort by live price (CN-24K-01: 5g * 7850 = 39250 + 3% GST = 40428; RG-22K-01: 10g * 7200 + 10% = 79200 + 3% = 81576)
    const catalog = await publicProductsController.findAll({ sort: 'price_asc' as any });
    expect(catalog.data.map((p: { sku: string; price?: number }) => [p.sku, p.price])).toEqual([
      ['CN-24K-01', 40428],
      ['RG-22K-01', 81576],
    ]);

    const initialBreakup = await publicProductsController.getPriceBreakup('prod-1');
    expect(initialBreakup.price).toBe(81576);

    // 2. Piece preview matches line preview (10g * 7200 + 12% making = 80640 + 3% GST = 83059)
    const pieceBreakup = await pricingController.getPiecePriceBreakup('pc-1', 'br-wag', cashierReq);
    expect(pieceBreakup.grossBillTotal).toBe(83059);

    const linePreview = await pricingController.previewLineItems(
      { branch_id: 'br-wag', items: [{ piece_id: 'pc-1' }] },
      cashierReq,
    );
    expect(linePreview.grossBillTotal).toBe(83059);

    // 3. Price Manager updates 22K gold rate to 7500 -> cache invalidates and catalog/previews update immediately
    //    (the request, approval and saving of rates are covered by pricing-db.spec.ts)
    ratesStore[0].rate = 7500;
    moduleRef.get(PricingEngineService).invalidateCache();

    const updatedBreakup = await publicProductsController.getPriceBreakup('prod-1');
    expect(updatedBreakup.price).toBe(84975); // 75000 + 7500 = 82500 + 3% GST (2475)

    // 4. Admin updates BillingConfig (GST 5%, ROUND_UP, allow_manual_rate_override = false)
    await mastersController.upsertBillingConfig(adminReq, {
      rounding_mode: RoundingMode.ROUND_UP,
      allow_manual_rate_override: false,
    });
    // GST changes every price, so it is not changed here but in Pricing Rules, with approval
    await expect(mastersController.upsertBillingConfig(adminReq, { default_gst_rate: 5 })).rejects.toThrow('Pricing Rules');
    billingConfigStore[0].default_gst_rate = 5;
    moduleRef.get(PricingEngineService).invalidateCache();

    // 5. Sales Exec quotation uses live 7500 (manual override 6000 blocked) & 5% GST
    const quotation = await staffController.calculateQuotation(
      {
        customer_name: 'Ramesh Patel',
        customer_phone: '9898012345',
        product_name: '22K Bridal Necklace',
        material: 'GOLD',
        purity: '22K',
        weight_gm: 10,
        rate_per_gram: 6000,
        making_charge_type: MakingChargeType.PERCENT,
      },
      salesExecReq,
    );
    expect(quotation.data.product.ratePerGram).toBe(7500);
    expect(quotation.data.breakup.gstRate).toBe('5%');
    expect(quotation.data.breakup.finalPayableTotal).toBe(88200);

    // 6. ProductForm unsaved preview reflects same 7500 rate & 5% GST
    const unsavedPreview = await pricingController.previewProductComponents({
      sku: 'PREVIEW-1',
      components: [
        { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 10, weight_unit: 'GM' },
        { component_type: 'MAKING', percentage_charge: 10 },
      ],
    });
    expect(unsavedPreview.price).toBe(86625);

    // 7. Cashier invoice finalization uses exact same unified rate (overrides 6000 -> 7500) & 5% GST
    const invoiceRes = await invoicesController.createInvoice(cashierReq, {
      branch_id: 'br-wag',
      selling_counter_outward_id: 'cout-1',
      customer_phone: '9898012345',
      payment_mode: PaymentMode.UPI,
      items: [
        {
          piece_id: 'pc-1',
          item_name: '22K Bridal Necklace',
          net_weight_gm: 10,
          rate_per_gm: 6000,
        },
      ],
    });
    expect(invoiceRes.success).toBe(true);
    expect(invoiceRes.data.totalAmount).toBe(88200);
    expect(lastCreatedInvoicePayload?.gst_amount).toBe(4200);
  });

  it('validates PreviewLinePricingDto strictly with ValidationPipe', async () => {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    await expect(
      pipe.transform(
        { items: [], extraInvalidField: true },
        { type: 'body', metatype: PreviewLinePricingDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
