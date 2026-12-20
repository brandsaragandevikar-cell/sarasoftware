import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { InvoicesService } from './invoices.service';
import { PrismaService } from '../prisma/prisma.service';
import { ForbiddenException } from '@nestjs/common';
import { InvoiceStatus, PaymentMode, Role, Status } from '@prisma/client';

describe('InvoicesService', () => {
  let service: InvoicesService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      jewelleryInvoice: { create: vi.fn() },
      productBranch: { findUnique: vi.fn(), update: vi.fn() },
      scheme: { update: vi.fn() },
      auditLog: { create: vi.fn() },
    };

    const prismaMock = {
      employeeBranch: { findMany: vi.fn() },
      branch: { findUnique: vi.fn() },
      customer: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
      metalRate: { findFirst: vi.fn().mockResolvedValue({ rate: 7100, unit: 'GM' }) },
      jewelleryInvoice: {
        count: vi.fn().mockResolvedValue(0),
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      invoicePayment: { count: vi.fn().mockResolvedValue(0) },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InvoicesService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<InvoicesService>(InvoicesService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('forbids branch-scoped CASHIER from billing under an unassigned branch', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-1' }]);

    await expect(
      service.createInvoice(
        { userId: 'cs-1', role: Role.CASHIER },
        {
          branch_id: 'br-2',
          customer_phone: '9898045120',
          items: [{ item_name: 'Gold Ring', net_weight_gm: 5, rate_per_gm: 7100 }],
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates itemized invoice with 3% GST and decrements branch stock', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-1' }]);
    prisma.branch.findUnique.mockResolvedValue({
      id: 'br-1',
      code: 'WAG',
      name: 'Waghodia Road',
      status: Status.ACTIVE,
    });
    prisma.customer.findFirst.mockResolvedValue({ id: 'cust-1', phone: '+919898045120' });
    prisma.__tx.productBranch.findUnique.mockResolvedValue({ stock_quantity: 2 });
    prisma.__tx.jewelleryInvoice.create.mockResolvedValue({
      id: 'inv-1',
      invoice_number: 'INV-WAG-2026-00001',
      purchased_at: new Date(),
      status: InvoiceStatus.PAID,
      subtotal: 71000,
      making_charges_total: 7100,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 2343,
      scheme_redeemed_amount: 0,
      total_amount: 80443,
      amount_paid: 80443,
      balance_due: 0,
      total_gold_weight_gm: 10,
      branch: { id: 'br-1', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      customer: { id: 'cust-1', full_name: 'Ramesh', phone: '+919898045120', email: null },
      sales_executive: null,
      cashier: { id: 'cs-1', name: 'Cashier', employee_code: 'CS1' },
      scheme: null,
      items: [],
      payments: [],
    });

    const res = await service.createInvoice(
      { userId: 'cs-1', role: Role.CASHIER },
      {
        branch_id: 'br-1',
        customer_phone: '9898045120',
        payment_mode: PaymentMode.UPI,
        items: [
          {
            product_id: 'prod-1',
            item_name: '22K Necklace',
            net_weight_gm: 10,
            rate_per_gm: 7100,
            making_charge_percent: 10,
          },
        ],
      },
    );

    expect(res.success).toBe(true);
    expect(res.data.totalAmount).toBe(80443);
    expect(prisma.__tx.productBranch.update).toHaveBeenCalledWith({
      where: { product_id_branch_id: { product_id: 'prod-1', branch_id: 'br-1' } },
      data: { stock_quantity: 1 },
    });
  });

  it('prevents CUSTOMER from reading another customer invoice', async () => {
    prisma.jewelleryInvoice.findUnique.mockResolvedValue({
      id: 'inv-1',
      customer_id: 'cust-other',
      branch_id: 'br-1',
      branch: { id: 'br-1', code: 'WAG', name: 'Waghodia' },
      items: [],
      payments: [],
    });

    await expect(
      service.findOne({ userId: 'cust-me', role: Role.CUSTOMER }, 'inv-1'),
    ).rejects.toThrow(ForbiddenException);
  });
});
