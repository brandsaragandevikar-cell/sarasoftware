import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CounterOutwardItemStatus,
  CounterOutwardStatus,
  InvoiceStatus,
  PaymentMode,
  PieceStatus,
  RestockDecision,
  Role,
  RoundingMode,
  Status,
  WhatsAppDeliveryStatus,
} from '@prisma/client';
import { InvoicesService } from './invoices.service';
import { PrismaService } from '../prisma/prisma.service';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';

describe('InvoicesService (Piece Lifecycle, PDF & WhatsApp)', () => {
  let service: InvoicesService;
  let prisma: any;
  let whatsappService: any;

  beforeEach(async () => {
    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      documentSeries: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ prefix: 'INV-WAG', padding: 5 }),
      },
      sellingCounterOutwardVoucher: { findUnique: vi.fn(), update: vi.fn() },
      sellingCounterOutwardItem: { updateMany: vi.fn() },
      jewelleryPiece: { findMany: vi.fn(), update: vi.fn() },
      jewelleryInvoice: { create: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
      jewelleryInvoiceItem: { deleteMany: vi.fn() },
      invoiceReversal: { create: vi.fn(), update: vi.fn() },
      productBranch: { findUnique: vi.fn(), update: vi.fn() },
      scheme: { update: vi.fn() },
      stockLedgerEntry: { create: vi.fn() },
      auditLog: { create: vi.fn() },
    };

    const prismaMock = {
      user: {
        findUnique: vi.fn().mockResolvedValue({ id: 'se-1', status: Status.ACTIVE }),
      },
      employeeTemporaryPermission: {
        findUnique: vi.fn().mockResolvedValue({ is_enabled: false }),
        findMany: vi.fn().mockResolvedValue([]),
      },
      employeeBranch: { findMany: vi.fn() },
      branch: { findUnique: vi.fn() },
      customer: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
      metalRate: { findFirst: vi.fn().mockResolvedValue({ rate: 7100, unit: 'GM' }) },
      billingConfig: {
        findFirst: vi.fn().mockResolvedValue({
          default_gst_rate: 3,
          rounding_mode: RoundingMode.NEAREST_RUPEE,
          default_making_charge_pct: 12,
          cashier_max_discount_pct: 5,
          reversal_window_days: 30,
          whatsapp_enabled: true,
        }),
      },
      sellingCounterOutwardVoucher: { findUnique: vi.fn(), findMany: vi.fn() },
      jewelleryPiece: { findUnique: vi.fn() },
      jewelleryInvoice: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      invoiceReversal: { findUnique: vi.fn() },
      invoicePayment: { count: vi.fn().mockResolvedValue(0) },
      whatsAppDeliveryAttempt: { findUnique: vi.fn() },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    whatsappService = {
      sendInvoicePdf: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoicesService,
        StockLedgerService,
        { provide: WhatsAppService, useValue: whatsappService },
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<InvoicesService>(InvoicesService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('finalizes Selling Counter Outward atomically, marks piece SOLD, and skips WhatsApp unless requested', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-wag',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      branch_id: 'br-wag',
      counter_id: 'ctr-1',
      sales_executive_id: 'se-1',
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
          piece: {
            id: 'pc-1',
            piece_code: 'PC-1',
            barcode: 'SG-2026-000001',
            purchase_inward_line_id: 'line-1',
            item_name: '22K Necklace',
            material: 'GOLD',
            purity: '22K',
            gross_weight_gm: 10.5,
            net_gold_weight_gm: 10,
            stone_weight_gm: 0.5,
            current_status: PieceStatus.PENDING_BILLING,
            current_branch_id: 'br-wag',
            is_blocked_for_billing: false,
          },
        },
      ],
    });
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      full_name: 'Ramesh Patel',
      phone: '+919898045120',
    });
    prisma.__tx.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
        },
      ],
    });
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        piece_code: 'PC-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.PENDING_BILLING,
        is_blocked_for_billing: false,
      },
    ]);
    prisma.__tx.jewelleryInvoice.create.mockResolvedValue({
      id: 'inv-1',
      invoice_number: 'INV-WAG-2026-27-00001',
      purchased_at: new Date(),
      status: InvoiceStatus.PAID,
      is_finalized: true,
      subtotal: 71000,
      making_charges_total: 8520,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 2386,
      rounding_amount: 0,
      scheme_redeemed_amount: 0,
      total_amount: 81906,
      amount_paid: 81906,
      balance_due: 0,
      total_gold_weight_gm: 10,
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898045120', email: null },
      items: [{ id: 'ii-1', piece_id: 'pc-1', barcode: 'SG-2026-000001', purchase_inward_line_id: 'line-1' }],
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    });

    const res = await service.createInvoice(
      { userId: 'cs-1', role: Role.CASHIER },
      {
        branch_id: 'br-wag',
        selling_counter_outward_id: 'cout-1',
        customer_phone: '9898045120',
        payment_mode: PaymentMode.CASH,
        items: [
          {
            piece_id: 'pc-1',
            item_name: '22K Necklace',
            net_weight_gm: 10,
            rate_per_gm: 7100,
            making_charge_percent: 12,
          },
        ],
      },
    );

    expect(res.success).toBe(true);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: expect.objectContaining({
        current_status: PieceStatus.SOLD,
        sold_invoice_id: 'inv-1',
      }),
    });
    expect(prisma.__tx.sellingCounterOutwardVoucher.update).toHaveBeenCalledWith({
      where: { id: 'cout-1' },
      data: expect.objectContaining({ status: CounterOutwardStatus.BILLED, billed_invoice_id: 'inv-1' }),
    });
    expect(whatsappService.sendInvoicePdf).not.toHaveBeenCalled();
  });

  it('prevents a second cashier from billing an already BILLED Selling Counter Outward', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-wag',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      branch_id: 'br-wag',
      status: CounterOutwardStatus.BILLED,
      items: [],
    });

    await expect(
      service.createInvoice(
        { userId: 'cs-2', role: Role.CASHIER },
        {
          branch_id: 'br-wag',
          selling_counter_outward_id: 'cout-1',
          customer_phone: '9898045120',
          items: [{ piece_id: 'pc-1', item_name: '22K Necklace', net_weight_gm: 10, rate_per_gm: 7100 }],
        },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks invoicing pieces awaiting Cashier receipt confirmation until scanned & confirmed', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-wag',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-await',
      voucher_number: 'COUT-2026-27-00009',
      branch_id: 'br-wag',
      counter_id: 'ctr-1',
      sales_executive_id: 'se-1',
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-await-1',
          piece_id: 'pc-1',
          item_status: CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
          cashier_receipt_confirmed: false,
          piece: {
            id: 'pc-1',
            piece_code: 'PC-1',
            barcode: 'SG-2026-000001',
            purchase_inward_line_id: 'line-1',
            item_name: '22K Necklace',
            material: 'GOLD',
            purity: '22K',
            gross_weight_gm: 10.5,
            net_gold_weight_gm: 10,
            stone_weight_gm: 0.5,
            current_status: PieceStatus.PENDING_BILLING,
            current_branch_id: 'br-wag',
            is_blocked_for_billing: false,
          },
        },
      ],
    });
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      full_name: 'Ramesh Patel',
      phone: '+919898045120',
    });

    await expect(
      service.createInvoice(
        { userId: 'cs-1', role: Role.CASHIER },
        {
          branch_id: 'br-wag',
          selling_counter_outward_id: 'cout-await',
          customer_phone: '9898045120',
          items: [{ piece_id: 'pc-1', item_name: '22K Necklace', net_weight_gm: 10, rate_per_gm: 7100 }],
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('supports partial billing (invoices purchased subset and sets Outward to PARTIALLY_BILLED)', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-wag',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    const twoItems = [
      {
        id: 'coi-1',
        piece_id: 'pc-1',
        item_status: CounterOutwardItemStatus.WITH_CASHIER,
        cashier_receipt_confirmed: true,
        piece: {
          id: 'pc-1',
          piece_code: 'PC-1',
          barcode: 'SG-2026-000001',
          purchase_inward_line_id: 'line-1',
          item_name: '22K Necklace',
          material: 'GOLD',
          purity: '22K',
          gross_weight_gm: 10.5,
          net_gold_weight_gm: 10,
          stone_weight_gm: 0.5,
          current_status: PieceStatus.PENDING_BILLING,
          current_branch_id: 'br-wag',
          is_blocked_for_billing: false,
        },
      },
      {
        id: 'coi-2',
        piece_id: 'pc-2',
        item_status: CounterOutwardItemStatus.WITH_CASHIER,
        cashier_receipt_confirmed: true,
        piece: {
          id: 'pc-2',
          piece_code: 'PC-2',
          barcode: 'SG-2026-000002',
          purchase_inward_line_id: 'line-2',
          item_name: '22K Bangles',
          material: 'GOLD',
          purity: '22K',
          gross_weight_gm: 12,
          net_gold_weight_gm: 11.5,
          stone_weight_gm: 0.5,
          current_status: PieceStatus.PENDING_BILLING,
          current_branch_id: 'br-wag',
          is_blocked_for_billing: false,
        },
      },
    ];
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-partial',
      voucher_number: 'COUT-2026-27-00008',
      branch_id: 'br-wag',
      counter_id: 'ctr-1',
      sales_executive_id: 'se-1',
      status: CounterOutwardStatus.HANDED_OVER,
      items: twoItems,
    });
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      full_name: 'Ramesh Patel',
      phone: '+919898045120',
    });
    prisma.__tx.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-partial',
      voucher_number: 'COUT-2026-27-00008',
      status: CounterOutwardStatus.HANDED_OVER,
      items: twoItems,
    });
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        piece_code: 'PC-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.PENDING_BILLING,
        is_blocked_for_billing: false,
      },
    ]);
    prisma.__tx.jewelleryInvoice.create.mockResolvedValue({
      id: 'inv-partial-1',
      invoice_number: 'INV-WAG-2026-27-00002',
      purchased_at: new Date(),
      status: InvoiceStatus.PAID,
      is_finalized: true,
      subtotal: 71000,
      making_charges_total: 8520,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 2386,
      rounding_amount: 0,
      scheme_redeemed_amount: 0,
      total_amount: 81906,
      amount_paid: 81906,
      balance_due: 0,
      total_gold_weight_gm: 10,
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898045120', email: null },
      items: [{ id: 'ii-p1', piece_id: 'pc-1', barcode: 'SG-2026-000001', purchase_inward_line_id: 'line-1' }],
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    });

    const res = await service.createInvoice(
      { userId: 'cs-1', role: Role.CASHIER },
      {
        branch_id: 'br-wag',
        selling_counter_outward_id: 'cout-partial',
        customer_phone: '9898045120',
        payment_mode: PaymentMode.CASH,
        items: [
          {
            piece_id: 'pc-1',
            item_name: '22K Necklace',
            net_weight_gm: 10,
            rate_per_gm: 7100,
            making_charge_percent: 12,
          },
        ],
      },
    );

    expect(res.success).toBe(true);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.sellingCounterOutwardItem.updateMany).toHaveBeenCalledWith({
      where: { counter_outward_id: 'cout-partial', piece_id: 'pc-1' },
      data: expect.objectContaining({
        item_status: CounterOutwardItemStatus.BILLED,
        billed_invoice_id: 'inv-partial-1',
      }),
    });
    expect(prisma.__tx.sellingCounterOutwardVoucher.update).toHaveBeenCalledWith({
      where: { id: 'cout-partial' },
      data: expect.objectContaining({
        status: CounterOutwardStatus.PARTIALLY_BILLED,
        billed_invoice_id: 'inv-partial-1',
      }),
    });
  });

  it('generates valid PDF on Print/Reprint and supports WhatsApp retry without altering invoice', async () => {
    const mockInvoice = {
      id: 'inv-1',
      invoice_number: 'INV-WAG-2026-27-00001',
      purchased_at: new Date(),
      status: InvoiceStatus.PAID,
      is_finalized: true,
      print_count: 1,
      subtotal: 71000,
      making_charges_total: 8520,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 2386,
      rounding_amount: 0,
      scheme_redeemed_amount: 0,
      total_amount: 81906,
      amount_paid: 81906,
      balance_due: 0,
      total_gold_weight_gm: 10,
      branch_id: 'br-wag',
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898045120', email: null },
      items: [
        {
          id: 'ii-1',
          item_name: '22K Necklace',
          barcode: 'SG-2026-000001',
          purity: '22K',
          gross_weight_gm: 10.5,
          net_weight_gm: 10,
          rate_per_gm: 7100,
          making_charge: 8520,
          stone_charge: 0,
          discount_amount: 0,
          gst_rate: 3,
          gst_amount: 2386,
          line_total: 81906,
        },
      ],
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    };
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.jewelleryInvoice.findUnique.mockResolvedValue(mockInvoice);
    prisma.jewelleryInvoice.update.mockResolvedValue({ ...mockInvoice, print_count: 2 });

    const pdfRes = await service.generateInvoicePdf({ userId: 'cs-1', role: Role.CASHIER }, 'inv-1');
    expect(pdfRes.printCount).toBe(2);
    expect(pdfRes.buffer.toString('utf8', 0, 8)).toBe('%PDF-1.4');

    prisma.whatsAppDeliveryAttempt.findUnique.mockResolvedValue({
      id: 'wa-1',
      invoice_id: 'inv-1',
      recipient_phone: '+919898045120',
      status: WhatsAppDeliveryStatus.FAILED,
    });
    whatsappService.sendInvoicePdf.mockResolvedValue({
      id: 'wa-2',
      status: WhatsAppDeliveryStatus.SENT,
      attempt_number: 2,
      recipient_phone: '+919898045120',
    });

    const retryRes = await service.retryInvoiceWhatsApp(
      { userId: 'cs-1', role: Role.CASHIER },
      'inv-1',
      'wa-1',
    );
    expect(retryRes.success).toBe(true);
    expect(retryRes.data.attempt_number).toBe(2);
  });

  it('records supervisor invoice reversal and separate physical inspection restock decision', async () => {
    prisma.invoiceReversal.findUnique.mockResolvedValue({
      id: 'rev-1',
      reversal_number: 'REV-2026-27-00001',
      branch_id: 'br-wag',
      restock_decision: RestockDecision.PENDING_INSPECTION,
      invoice: {
        id: 'inv-1',
        selling_counter_id: 'ctr-1',
        items: [{ piece_id: 'pc-1' }],
      },
    });
    prisma.__tx.invoiceReversal.update.mockResolvedValue({
      id: 'rev-1',
      restock_decision: RestockDecision.RESTOCK_TO_COUNTER,
    });

    const res = await service.inspectAndRestockReversal(
      { userId: 'sup-1', role: Role.SUPERVISOR },
      'rev-1',
      {
        restock_decision: RestockDecision.RESTOCK_TO_COUNTER,
        inspection_note: 'Hallmark verified intact',
      },
    );

    expect(res.success).toBe(true);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: expect.objectContaining({
        current_status: PieceStatus.COUNTER_AVAILABLE,
        sold_invoice_id: null,
      }),
    });
  });

  it('blocks Sales Executive invoice preparation when SPECIAL_DAY_BILLING is OFF and blocks discount/payment/scheme bypass when ON', async () => {
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: false });

    await expect(
      service.createInvoice(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        {
          branch_id: 'br-wag',
          selling_counter_outward_id: 'cout-1',
          customer_phone: '9898045120',
          items: [{ piece_id: 'pc-1', item_name: '22K Necklace', net_weight_gm: 10, rate_per_gm: 7100 }],
        },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Enable SPECIAL_DAY_BILLING
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: true });

    // Discount rejected for Sales Executive
    await expect(
      service.createInvoice(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        {
          branch_id: 'br-wag',
          selling_counter_outward_id: 'cout-1',
          customer_phone: '9898045120',
          items: [
            {
              piece_id: 'pc-1',
              item_name: '22K Necklace',
              net_weight_gm: 10,
              rate_per_gm: 7100,
              discount_amount: 500,
            },
          ],
        },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Payment rejected for Sales Executive
    await expect(
      service.createInvoice(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        {
          branch_id: 'br-wag',
          selling_counter_outward_id: 'cout-1',
          customer_phone: '9898045120',
          payment_mode: PaymentMode.CASH,
          items: [{ piece_id: 'pc-1', item_name: '22K Necklace', net_weight_gm: 10, rate_per_gm: 7100 }],
        },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Scheme redemption rejected for Sales Executive
    await expect(
      service.createInvoice(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        {
          branch_id: 'br-wag',
          selling_counter_outward_id: 'cout-1',
          customer_phone: '9898045120',
          scheme_id: 'sch-1',
          items: [{ piece_id: 'pc-1', item_name: '22K Necklace', net_weight_gm: 10, rate_per_gm: 7100 }],
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates PENDING invoice by Special-Day Sales Exec reserving pieces, then enforces Cashier discount limit, Manager higher discount, and single-move finalization after permission revocation', async () => {
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: true });
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-wag',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    const outwardItems = [
      {
        id: 'coi-1',
        piece_id: 'pc-1',
        item_status: CounterOutwardItemStatus.WITH_CASHIER,
        cashier_receipt_confirmed: true,
        piece: {
          id: 'pc-1',
          piece_code: 'PC-1',
          barcode: 'SG-2026-000001',
          purchase_inward_line_id: 'line-1',
          item_name: '22K Necklace',
          material: 'GOLD',
          purity: '22K',
          gross_weight_gm: 10.5,
          net_gold_weight_gm: 10,
          stone_weight_gm: 0.5,
          current_status: PieceStatus.PENDING_BILLING,
          current_branch_id: 'br-wag',
          is_blocked_for_billing: false,
          pending_invoice_id: null as string | null,
        },
      },
    ];
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      branch_id: 'br-wag',
      counter_id: 'ctr-1',
      sales_executive_id: 'se-1',
      status: CounterOutwardStatus.HANDED_OVER,
      items: outwardItems,
    });
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      full_name: 'Ramesh Patel',
      phone: '+919898045120',
    });
    prisma.__tx.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      status: CounterOutwardStatus.HANDED_OVER,
      items: outwardItems,
    });
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue([outwardItems[0].piece]);
    prisma.__tx.jewelleryInvoice.create.mockResolvedValue({
      id: 'inv-pend-1',
      invoice_number: 'INV-WAG-2026-27-00010',
      branch_id: 'br-wag',
      selling_counter_outward_id: 'cout-1',
      status: InvoiceStatus.PENDING,
      is_finalized: false,
      prepared_by_id: 'se-1',
      sales_executive_id: 'se-1',
      cashier_id: null,
      subtotal: 71000,
      making_charges_total: 8520,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 2386,
      total_amount: 81906,
      amount_paid: 0,
      balance_due: 81906,
      total_gold_weight_gm: 10,
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898045120', email: null },
      prepared_by: { id: 'se-1', name: 'Sales Exec', employee_code: 'EMP-SE-001' },
      items: [
        {
          id: 'ii-p1',
          piece_id: 'pc-1',
          barcode: 'SG-2026-000001',
          item_name: '22K Necklace',
          material: 'GOLD',
          purity: '22K',
          quantity: 1,
          gross_weight_gm: 10.5,
          net_weight_gm: 10,
          rate_per_gm: 7100,
          making_charge: 8520,
          stone_charge: 0,
          discount_amount: 0,
          gst_rate: 3,
          gst_amount: 2386,
          line_total: 81906,
        },
      ],
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    });

    const pendingRes = await service.createInvoice(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      {
        branch_id: 'br-wag',
        selling_counter_outward_id: 'cout-1',
        customer_phone: '9898045120',
        items: [{ piece_id: 'pc-1', item_name: '22K Necklace', net_weight_gm: 10, rate_per_gm: 7100 }],
      },
    );

    expect(pendingRes.success).toBe(true);
    expect(pendingRes.data.status).toBe(InvoiceStatus.PENDING);
    expect(pendingRes.data.isFinalized).toBe(false);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: { pending_invoice_id: 'inv-pend-1' },
    });

    // Turn SPECIAL_DAY_BILLING OFF -> Sales Exec blocked, but existing PENDING invoice still actionable by Cashier/Manager
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: false });

    const pendingStored = {
      id: 'inv-pend-1',
      invoice_number: 'INV-WAG-2026-27-00010',
      branch_id: 'br-wag',
      customer_id: 'cust-1',
      selling_counter_outward_id: 'cout-1',
      sales_executive_id: 'se-1',
      prepared_by_id: 'se-1',
      status: InvoiceStatus.PENDING,
      is_finalized: false,
      discount_amount: 0,
      discount_applied_by_id: null,
      subtotal: 71000,
      making_charges_total: 8520,
      stone_charges_total: 0,
      scheme_id: null,
      scheme_redeemed_amount: 0,
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      items: [
        {
          piece_id: 'pc-1',
          barcode: 'SG-2026-000001',
          item_name: '22K Necklace',
          material: 'GOLD',
          purity: '22K',
          quantity: 1,
          gross_weight_gm: 10.5,
          net_weight_gm: 10,
          rate_per_gm: 7100,
          making_charge: 8520,
          stone_charge: 0,
          discount_amount: 0,
          gst_rate: 3,
          created_at: new Date(),
        },
      ],
    };

    prisma.jewelleryInvoice.findUnique.mockResolvedValue(pendingStored);
    outwardItems[0].piece.pending_invoice_id = 'inv-pend-1';

    // Cashier exceeding 5% cap (e.g. 10%) is rejected
    await expect(
      service.updatePendingInvoice(
        { userId: 'cs-1', role: Role.CASHIER },
        'inv-pend-1',
        { discount_percent: 10 },
      ),
    ).rejects.toThrow(ForbiddenException);

    // Manager applying 10% discount succeeds
    prisma.__tx.jewelleryInvoice.update.mockResolvedValue({
      ...pendingStored,
      discount_amount: 7952,
      discount_applied_by_id: 'mgr-1',
      total_amount: 73715,
      balance_due: 73715,
      total_gold_weight_gm: 10,
      discount_applied_by: { id: 'mgr-1', name: 'Manager', role: Role.MANAGER, employee_code: 'EMP-MGR-001' },
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    });

    const mgrEdit = await service.updatePendingInvoice(
      { userId: 'mgr-1', role: Role.MANAGER },
      'inv-pend-1',
      { discount_percent: 10 },
    );
    expect(mgrEdit.data.discountAmount).toBe(7952);

    // Cashier now finalizes the Manager-discounted invoice (without altering discount) & collects CASH payment
    const managerEditedPending = {
      ...pendingStored,
      discount_amount: 7952,
      discount_applied_by_id: 'mgr-1',
      items: [{ ...pendingStored.items[0], discount_amount: 7952 }],
    };
    prisma.jewelleryInvoice.findUnique.mockResolvedValue(managerEditedPending);
    prisma.__tx.jewelleryInvoice.findUnique.mockResolvedValue(managerEditedPending);
    prisma.__tx.jewelleryInvoice.update.mockResolvedValue({
      ...managerEditedPending,
      status: InvoiceStatus.PAID,
      is_finalized: true,
      finalized_at: new Date(),
      cashier_id: 'cs-1',
      total_amount: 73715,
      amount_paid: 73715,
      balance_due: 0,
      total_gold_weight_gm: 10,
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898045120', email: null },
      prepared_by: { id: 'se-1', name: 'Sales Exec', employee_code: 'EMP-SE-001' },
      cashier: { id: 'cs-1', name: 'Cashier', employee_code: 'EMP-CS-001' },
      discount_applied_by: { id: 'mgr-1', name: 'Manager', role: Role.MANAGER, employee_code: 'EMP-MGR-001' },
      items: [{ id: 'ii-p1', piece_id: 'pc-1', barcode: 'SG-2026-000001' }],
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    });

    const finRes = await service.finalizePendingInvoice(
      { userId: 'cs-1', role: Role.CASHIER },
      'inv-pend-1',
      { payment_mode: PaymentMode.CASH, amount_paid: 73715 },
    );

    expect(finRes.success).toBe(true);
    expect(finRes.data.status).toBe(InvoiceStatus.PAID);
    expect(finRes.data.isFinalized).toBe(true);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: expect.objectContaining({
        current_status: PieceStatus.SOLD,
        pending_invoice_id: null,
        sold_invoice_id: 'inv-pend-1',
      }),
    });
  });

  it('cancels PENDING invoice and releases piece reservation without marking SOLD', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.jewelleryInvoice.findUnique.mockResolvedValue({
      id: 'inv-pend-cancel',
      invoice_number: 'INV-WAG-2026-27-00011',
      branch_id: 'br-wag',
      status: InvoiceStatus.PENDING,
      is_finalized: false,
      items: [{ piece_id: 'pc-1' }],
    });
    prisma.__tx.jewelleryInvoice.update.mockResolvedValue({
      id: 'inv-pend-cancel',
      invoice_number: 'INV-WAG-2026-27-00011',
      status: InvoiceStatus.CANCELLED,
      is_finalized: false,
      cancel_reason: 'Customer left',
      total_gold_weight_gm: 10,
      branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      items: [],
      payments: [],
      reversals: [],
      whatsappDeliveries: [],
    });

    const cancelRes = await service.cancelPendingInvoice(
      { userId: 'cs-1', role: Role.CASHIER },
      'inv-pend-cancel',
      { reason: 'Customer left' },
    );

    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.status).toBe(InvoiceStatus.CANCELLED);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: { pending_invoice_id: null },
    });
  });

  it('inherits MAKING, STONE, and DIAMOND charges from linked Product components during Cashier billing', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-wag' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-wag',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    prisma.metalRate.findMany = vi.fn().mockResolvedValue([
      { id: 'r1', material: 'GOLD', purity: '22K', rate: 7000, unit: 'GM', is_active: true, effective_from: new Date() },
      { id: 'r2', material: 'DIAMOND', purity: 'VVS', rate: 50000, unit: 'CT', is_active: true, effective_from: new Date() },
    ]);
    prisma.purityMaster = { findMany: vi.fn().mockResolvedValue([]) };
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      full_name: 'Ramesh Patel',
      phone: '+919898045120',
    });

    const linkedPiece = {
      id: 'pc-linked',
      piece_code: 'PC-L1',
      barcode: 'SG-2026-000777',
      product_id: 'prod-linked',
      purchase_inward_line_id: 'line-777',
      item_name: '22K Diamond Pendant',
      material: 'GOLD',
      purity: '22K',
      gross_weight_gm: 10.5,
      net_gold_weight_gm: 10,
      stone_weight_gm: 0.5,
      diamond_weight_ct: 0.2,
      current_status: PieceStatus.PENDING_BILLING,
      current_branch_id: 'br-wag',
      is_blocked_for_billing: false,
      product: {
        id: 'prod-linked',
        sku: 'SG-2026-000777',
        category: { name: 'Pendants' },
        components: [
          { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 10, weight_unit: 'GM' },
          { component_type: 'DIAMOND', material: 'DIAMOND', weight: 0.2, weight_unit: 'CT' },
          { component_type: 'STONE', fixed_charge: 1000 },
          { component_type: 'MAKING', percentage_charge: 14, fixed_charge: 0 },
        ],
      },
    };

    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-linked',
      voucher_number: 'COUT-2026-27-00077',
      branch_id: 'br-wag',
      counter_id: 'ctr-1',
      sales_executive_id: 'se-1',
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-linked',
          piece_id: 'pc-linked',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
          piece: linkedPiece,
        },
      ],
    });
    prisma.__tx.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-linked',
      voucher_number: 'COUT-2026-27-00077',
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-linked',
          piece_id: 'pc-linked',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
        },
      ],
    });
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue([linkedPiece]);

    let capturedData: any = null;
    prisma.__tx.jewelleryInvoice.create.mockImplementation(async ({ data }: { data: any }) => {
      capturedData = data;
      return {
        id: 'inv-linked',
        invoice_number: 'INV-WAG-2026-27-00077',
        purchased_at: new Date(),
        status: InvoiceStatus.PAID,
        is_finalized: true,
        subtotal: data.subtotal,
        making_charges_total: data.making_charges_total,
        stone_charges_total: data.stone_charges_total,
        discount_amount: 0,
        gst_amount: data.gst_amount,
        rounding_amount: data.rounding_amount,
        scheme_redeemed_amount: 0,
        total_amount: data.total_amount,
        amount_paid: data.total_amount,
        balance_due: 0,
        total_gold_weight_gm: 10,
        branch: { id: 'br-wag', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
        customer: { id: 'cust-1', full_name: 'Ramesh Patel', phone: '+919898045120', email: null },
        items: [],
        payments: [],
        reversals: [],
        whatsappDeliveries: [],
      };
    });

    const res = await service.createInvoice(
      { userId: 'cs-1', role: Role.CASHIER },
      {
        branch_id: 'br-wag',
        selling_counter_outward_id: 'cout-linked',
        customer_phone: '9898045120',
        payment_mode: PaymentMode.UPI,
        items: [{ piece_id: 'pc-linked', item_name: '22K Diamond Pendant' }],
      },
    );

    // 10g * 7000 = 70000 metal + 14% making (9800) + stone 1000 + diamond 10000 (11000) = 90800 + 3% GST (2724) = 93524
    expect(res.success).toBe(true);
    expect(capturedData.making_charges_total).toBe(9800);
    expect(capturedData.stone_charges_total).toBe(11000);
    expect(capturedData.total_amount).toBe(93524);
  });
});
