import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { CustomersService } from './customers.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  DeletionRequestStatus,
  InvoiceStatus,
  RegistrationSource,
  Role,
  Status,
} from '@prisma/client';

describe('CustomersService', () => {
  let service: CustomersService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      customer: { create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      customerDeletionRequest: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
      sellingCounterOutwardVoucher: { updateMany: vi.fn() },
      jewelleryInvoice: { count: vi.fn().mockResolvedValue(0) },
      scheme: { count: vi.fn().mockResolvedValue(0) },
      invoicePayment: { count: vi.fn().mockResolvedValue(0) },
      schemePayment: { count: vi.fn().mockResolvedValue(0) },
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
      customer: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      customerDeletionRequest: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
      employeeBranch: {
        findMany: vi.fn().mockResolvedValue([{ branch_id: 'br-1' }]),
      },
      branch: {
        findUnique: vi.fn(),
      },
      jewelleryInvoice: {
        findMany: vi.fn(),
      },
      scheme: {
        findMany: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomersService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<CustomersService>(CustomersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('reuses existing app-registered customer without overwriting verified name or PIN when Special-Day Billing is ON', async () => {
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: true });
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-app-1',
      phone: '+919898045120',
      full_name: 'Rameshbhai Patel',
      email: 'ramesh@example.com',
      pin_hash: 'hashed-mpin',
      is_phone_verified: true,
      registration_source: RegistrationSource.SELF_APP,
      membership_tier: 'SARA Privilege Gold',
      status: Status.ACTIVE,
      preferred_branch: null,
      created_at: new Date(),
    });

    const res = await service.createOrLinkByStaff(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      { phone: '9898045120', full_name: 'Ramesh' },
    );

    expect(res.alreadyExists).toBe(true);
    expect(res.data.id).toBe('cust-app-1');
    expect(res.data.fullName).toBe('Rameshbhai Patel');
    expect(prisma.customer.update).not.toHaveBeenCalled();
  });

  it('aggregates cross-branch buying history across two branches for Super Admin', async () => {
    prisma.customer.findUnique.mockResolvedValue({
      id: 'cust-1',
      phone: '+919898045120',
      full_name: 'Rameshbhai Patel',
      email: 'ramesh@example.com',
      registration_source: RegistrationSource.SELF_APP,
      is_phone_verified: true,
      pin_hash: 'hash',
      membership_tier: 'SARA Privilege Gold',
      status: Status.ACTIVE,
      created_at: new Date(),
      preferred_branch: null,
      created_by_employee: null,
    });

    const invBranchA = {
      id: 'inv-1',
      invoice_number: 'INV-ALK-2026-00001',
      purchased_at: new Date('2026-10-01'),
      status: InvoiceStatus.PAID,
      branch: { id: 'br-a', code: 'ALK', name: 'Alkapuri Branch', city: 'Vadodara' },
      sales_executive: { id: 'se-1', name: 'Sales A', employee_code: 'SE1' },
      cashier: { id: 'cs-1', name: 'Cashier A', employee_code: 'CS1' },
      scheme: null,
      scheme_redeemed_amount: 0,
      subtotal: 100000,
      making_charges_total: 12000,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 3360,
      total_amount: 115360,
      amount_paid: 115360,
      balance_due: 0,
      total_gold_weight_gm: 14.5,
      remarks: null,
      items: [],
      payments: [],
    };

    const invBranchB = {
      id: 'inv-2',
      invoice_number: 'INV-WAG-2026-00001',
      purchased_at: new Date('2026-11-15'),
      status: InvoiceStatus.PAID,
      branch: { id: 'br-b', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
      sales_executive: { id: 'se-2', name: 'Sales B', employee_code: 'SE2' },
      cashier: { id: 'cs-2', name: 'Cashier B', employee_code: 'CS2' },
      scheme: null,
      scheme_redeemed_amount: 0,
      subtotal: 70000,
      making_charges_total: 8000,
      stone_charges_total: 0,
      discount_amount: 0,
      gst_amount: 2340,
      total_amount: 80340,
      amount_paid: 80340,
      balance_due: 0,
      total_gold_weight_gm: 10.0,
      remarks: null,
      items: [],
      payments: [],
    };

    prisma.jewelleryInvoice.findMany
      .mockResolvedValueOnce([invBranchB, invBranchA])
      .mockResolvedValueOnce([invBranchB, invBranchA]);
    prisma.scheme.findMany.mockResolvedValue([]);

    const res = await service.getCustomerCrossBranchHistory('cust-1');

    expect(res.data.summary.totalInvoices).toBe(2);
    expect(res.data.summary.totalSpentINR).toBe(195700);
    expect(res.data.summary.totalGoldBoughtGm).toBe(24.5);
    expect(res.data.summary.branchesVisitedCount).toBe(2);
    expect(res.data.branchBreakdown).toHaveLength(2);
  });

  it('lists all customers for admin with safe limit fallback and cross-branch totals', async () => {
    prisma.customer.count.mockResolvedValue(1);
    prisma.customer.findMany.mockResolvedValue([
      {
        id: 'cust-1',
        phone: '+919898045120',
        full_name: 'Rameshbhai Patel',
        email: null,
        city: 'Vadodara',
        membership_tier: 'SARA Privilege Gold',
        is_phone_verified: true,
        pin_hash: 'hash',
        registration_source: RegistrationSource.SELF_APP,
        preferred_branch: { id: 'br-a', code: 'ALK', name: 'Alkapuri', city: 'Vadodara' },
        created_by_employee: null,
        status: Status.ACTIVE,
        created_at: new Date(),
        invoices: [
          {
            id: 'inv-1',
            branch_id: 'br-a',
            total_amount: 50000,
            amount_paid: 50000,
            total_gold_weight_gm: 6.5,
            purchased_at: new Date(),
            branch: { id: 'br-a', code: 'ALK', name: 'Alkapuri' },
          },
          {
            id: 'inv-2',
            branch_id: 'br-b',
            total_amount: 75000,
            amount_paid: 75000,
            total_gold_weight_gm: 9.25,
            purchased_at: new Date(),
            branch: { id: 'br-b', code: 'WAG', name: 'Waghodia Road' },
          },
        ],
        schemes: [
          {
            id: 'sch-1',
            branch_id: 'br-b',
            total_amount_paid: 10000,
            status: 'ACTIVE',
            branch: { id: 'br-b', code: 'WAG', name: 'Waghodia Road' },
          },
        ],
      },
    ]);

    const res = await service.findAllAdmin({ limit: 'invalid', offset: '-5' });

    expect(res.success).toBe(true);
    expect(res.total).toBe(1);
    expect(prisma.customer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100, skip: 0 }),
    );
    expect(res.data[0].stats.totalSpentINR).toBe(125000);
    expect(res.data[0].stats.totalGoldBoughtGm).toBe(15.75);
    expect(res.data[0].stats.totalSchemePaidINR).toBe(10000);
    expect(res.data[0].stats.branchesVisited).toHaveLength(2);
  });

  it('blocks Sales Executive from creating or editing customers when SPECIAL_DAY_BILLING is OFF', async () => {
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: false });

    await expect(
      service.createOrLinkByStaff(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        { phone: '9898045120', full_name: 'Walk In' },
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.updateCustomerByStaff(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        'cust-1',
        { full_name: 'Updated Name' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows Special-Day Sales Exec to edit & submit deletion request, prevents direct delete, and allows Cashier delete ONLY with 0 linked records', async () => {
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: true });
    prisma.customer.findUnique.mockResolvedValue({
      id: 'cust-dup',
      phone: '+919988776655',
      full_name: 'Typo Patron',
      email: null,
      city: 'Vadodara',
      address: null,
      pincode: null,
    });
    prisma.__tx.customer.update.mockResolvedValue({
      id: 'cust-dup',
      phone: '+919988776655',
      full_name: 'Corrected Patron',
      email: null,
      city: 'Vadodara',
      address: null,
      pincode: null,
      preferred_branch: null,
    });

    const editRes = await service.updateCustomerByStaff(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      'cust-dup',
      { full_name: 'Corrected Patron' },
    );
    expect(editRes.success).toBe(true);
    expect(editRes.data.fullName).toBe('Corrected Patron');

    await expect(
      service.deleteCustomerByAuthorizedStaff({ userId: 'se-1', role: Role.SALES_EXECUTIVE }, 'cust-dup'),
    ).rejects.toThrow(ForbiddenException);

    prisma.__tx.customerDeletionRequest.create.mockResolvedValue({
      id: 'del-req-1',
      customer_id: 'cust-dup',
      customer_phone: '+919988776655',
      customer_name: 'Corrected Patron',
      status: DeletionRequestStatus.PENDING,
      reason: 'Duplicate profile',
    });

    const reqRes = await service.requestCustomerDeletion(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      'cust-dup',
      { reason: 'Duplicate profile' },
    );
    expect(reqRes.data.status).toBe(DeletionRequestStatus.PENDING);

    // Reject approval if customer has an invoice
    prisma.customerDeletionRequest.findUnique.mockResolvedValue({
      id: 'del-req-1',
      customer_id: 'cust-dup',
      customer_phone: '+919988776655',
      customer_name: 'Corrected Patron',
      requested_by_id: 'se-1',
      reason: 'Duplicate profile',
      status: DeletionRequestStatus.PENDING,
    });
    prisma.__tx.jewelleryInvoice.count.mockResolvedValueOnce(1);

    await expect(
      service.reviewDeletionRequest(
        { userId: 'cs-1', role: Role.CASHIER },
        'del-req-1',
        { action: 'APPROVE' },
      ),
    ).rejects.toThrow(ConflictException);

    // Succeeds when 0 invoices, 0 schemes, 0 payments
    prisma.__tx.jewelleryInvoice.count.mockResolvedValueOnce(0);
    prisma.__tx.customerDeletionRequest.update.mockResolvedValue({
      id: 'del-req-1',
      status: DeletionRequestStatus.APPROVED,
    });

    const appRes = await service.reviewDeletionRequest(
      { userId: 'cs-1', role: Role.CASHIER },
      'del-req-1',
      { action: 'APPROVE', note: 'Verified clean duplicate' },
    );
    expect(appRes.success).toBe(true);
    expect(prisma.__tx.customer.delete).toHaveBeenCalledWith({ where: { id: 'cust-dup' } });
  });
});
