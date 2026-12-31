/**
 * The figures of the Dashboard on a real, empty PostgreSQL database (all migrations applied):
 *   set TEST_DATABASE_URL to a database whose name contains "test", then run: npx vitest run src/dashboard/dashboard-db.spec.ts
 * It writes and deletes data, so it refuses any other database.
 */
import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { type InvoiceStatus, type PieceStatus, Role } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const url = process.env.TEST_DATABASE_URL;
const NOW = new Date('2026-12-31T06:30:00.000Z'); // noon in India
const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

describe.skipIf(!url)('Dashboard on a real database', () => {
  let app: TestingModule;
  let prisma: import('../prisma/prisma.service').PrismaService;
  let dashboard: import('./dashboard.service').DashboardService;
  const who: Record<'admin' | 'supervisor' | 'manager' | 'lost', { userId: string; role: Role }> = {} as never;
  let own: string;
  let other: string;
  let n = 0;

  beforeAll(async () => {
    if (!/test/i.test(new URL(url!).pathname)) throw new Error('TEST_DATABASE_URL must name a test database');
    process.env.DATABASE_URL = url;
    const { PrismaModule } = await import('../prisma/prisma.module');
    const { DashboardModule } = await import('./dashboard.module');
    app = await Test.createTestingModule({ imports: [PrismaModule, DashboardModule] }).compile();
    prisma = app.get((await import('../prisma/prisma.service')).PrismaService, { strict: false });
    dashboard = app.get((await import('./dashboard.service')).DashboardService, { strict: false });
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(`TRUNCATE "User","Branch","Category","Product","Customer","Supplier","SchemeType","WebsiteInquiry" CASCADE`);
    const user = async (name: string, role: Role) => ({ userId: (await prisma.user.create({ data: { name, mobile: name, password_hash: 'x', role } })).id, role });
    who.admin = await user('admin', Role.ADMIN);
    who.supervisor = await user('supervisor', Role.SUPERVISOR);
    who.manager = await user('manager', Role.MANAGER);
    who.lost = await user('lost', Role.MANAGER);
    own = (await prisma.branch.create({ data: { code: 'OWN', name: 'Own' } })).id;
    other = (await prisma.branch.create({ data: { code: 'OTH', name: 'Other' } })).id;
    await prisma.employeeBranch.create({
      data: { employee_id: who.manager.userId, branch_id: own, role: Role.MANAGER, is_primary: true, effective_from: daysAgo(400), assigned_by_admin_id: who.admin.userId },
    });
  });

  const customer = async (full_name: string | null, created_at = daysAgo(300)) => (await prisma.customer.create({ data: { full_name, phone: `+91${++n}`, created_at } })).id;
  interface Item { item_name?: string; category_name?: string; material?: string; diamond_weight_ct?: number; product_id?: string; line_total: number }
  const bill = async (b: { customer: string; at: Date; total: number; sip?: number; branch?: string; status?: InvoiceStatus; items?: Item[] }) =>
    prisma.jewelleryInvoice.create({
      data: {
        invoice_number: `T-${++n}`, customer_id: b.customer, branch_id: b.branch ?? own, purchased_at: b.at, created_at: b.at,
        subtotal: b.total, total_amount: b.total, scheme_redeemed_amount: b.sip ?? 0,
        status: b.status ?? 'PAID', is_finalized: b.status !== 'PENDING',
        items: { create: (b.items ?? [{ line_total: b.total }]).map((i) => ({ item_name: 'Ring', ...i })) },
      },
    });
  const product = async (name: string, more: object = {}) => (await prisma.product.create({ data: { sku: `S${++n}`, slug: `s${n}`, name, ...more } })).id;
  const piece = async (product_id: string, status: PieceStatus, branch = own, barcode: string | null = `B${++n}`) => {
    const supplier = await prisma.supplier.upsert({ where: { code: 'SUP' }, update: {}, create: { code: 'SUP', name: 'Supplier' } });
    const voucher = await prisma.purchaseInwardVoucher.create({
      data: {
        voucher_number: `V${++n}`, branch_id: branch, supplier_id: supplier.id, supplier_bill_number: '1', supplier_bill_date: NOW, created_by_id: who.admin.userId,
        lines: { create: { line_no: 1, item_name: 'x' } },
      },
      include: { lines: true },
    });
    return prisma.jewelleryPiece.create({
      data: { piece_code: `P${++n}`, barcode, purchase_inward_id: voucher.id, purchase_inward_line_id: voucher.lines[0].id, product_id, item_name: 'x', current_status: status, current_branch_id: branch },
    });
  };
  const sold = async (pieceId: string, at: Date) =>
    prisma.stockLedgerEntry.create({ data: { piece_id: pieceId, to_status: 'SOLD', voucher_type: 'SALES_INVOICE', voucher_id: 'x', voucher_number: 'x', performed_by_id: who.admin.userId, created_at: at } });

  it('gives zeros, nothing to compare and empty lists on an empty database', async () => {
    expect(await dashboard.overview(who.admin, 30, NOW)).toEqual({
      days: 30,
      sales: { value: 0, change: null }, orders: { value: 0, change: null }, average: { value: 0, change: null }, customers: { value: 0, change: null },
      kinds: ['Gold', 'Diamond', 'Silver', 'Other'].map((name) => ({ name, value: 0 })),
      grewMost: null, recentCustomers: [], topProducts: [], stock: { inStock: 0, low: 0, out: 0 }, sip: { active: 0, paid: 0 }, alerts: [],
    });
    const { points } = await dashboard.sales(who.admin, '1Y', NOW);
    expect(points).toHaveLength(12);
    expect(points.every((p) => p.value === 0 && p.orders === 0)).toBe(true);
  });

  it('counts finished bills only, with the part paid by Gold SIP, against the period before', async () => {
    const neha = await customer('Neha Sharma');
    await bill({ customer: neha, at: daysAgo(1), total: 20_000, sip: 80_000 });
    await bill({ customer: neha, at: daysAgo(2), total: 50_000, status: 'PARTIALLY_PAID' });
    for (const status of ['PENDING', 'CANCELLED', 'REFUNDED'] as const) await bill({ customer: neha, at: daysAgo(3), total: 999, status });
    await bill({ customer: neha, at: daysAgo(40), total: 100_000 });
    await bill({ customer: neha, at: daysAgo(70), total: 777 });
    const seen = await dashboard.overview(who.admin, 30, NOW);
    expect(seen.sales).toEqual({ value: 150_000, change: 50 });
    expect(seen.orders).toEqual({ value: 2, change: 100 });
    expect(seen.average).toEqual({ value: 75_000, change: -25 });
  });

  it('puts a bill at night on its Indian day', async () => {
    const c = await customer('Night');
    await bill({ customer: c, at: new Date('2026-12-29T18:29:00.000Z'), total: 100 }); // 29 December, 23:59
    await bill({ customer: c, at: new Date('2026-12-29T18:31:00.000Z'), total: 200 }); // 30 December, 0:01
    const { points } = await dashboard.sales(who.admin, '1M', NOW);
    expect(points.slice(-3)).toEqual([
      { from: '2026-12-29', to: '2026-12-29', value: 100, orders: 1 },
      { from: '2026-12-30', to: '2026-12-30', value: 200, orders: 1 },
      { from: '2026-12-31', to: '2026-12-31', value: 0, orders: 0 },
    ]);
    // The first minute of the 7 days counts, the minute before belongs to the period before
    await bill({ customer: c, at: new Date('2026-12-24T18:30:00.000Z'), total: 1000 });
    await bill({ customer: c, at: new Date('2026-12-24T18:29:59.000Z'), total: 650 });
    expect((await dashboard.overview(who.admin, 7, NOW)).sales).toEqual({ value: 1300, change: 100 });
  });

  it('splits the items by kind and finds the best products and the category that grew most', async () => {
    const c = await customer('A');
    const ring = await product('Diamond Ring', { system_photos: ['/uploads/shop.jpg'], images: { create: [{ image_url: '/uploads/2.jpg' }, { image_url: '/uploads/main.jpg', is_primary: true }] } });
    const chain = await product('Chain', { system_photos: ['/uploads/chain.jpg'] });
    await bill({ customer: c, at: daysAgo(35), total: 60, items: [{ product_id: ring, category_name: 'Rings', line_total: 50 }, { product_id: chain, category_name: 'Chain', line_total: 10 }] });
    await bill({
      customer: c, at: daysAgo(1), total: 220,
      items: [
        { product_id: ring, category_name: 'Rings', diamond_weight_ct: 0.2, line_total: 75 },
        { product_id: chain, category_name: 'Chain', line_total: 60 },
        { item_name: 'Loose coin', material: 'SILVER', line_total: 40 },
        { item_name: 'Loose coin', material: 'silver', line_total: 15 },
        { item_name: 'Band', material: 'PLATINUM', line_total: 30 },
      ],
    });
    const seen = await dashboard.overview(who.admin, 30, NOW);
    expect(seen.kinds).toEqual([{ name: 'Gold', value: 60 }, { name: 'Diamond', value: 75 }, { name: 'Silver', value: 55 }, { name: 'Other', value: 30 }]);
    expect(seen.topProducts).toEqual([
      { name: 'Diamond Ring', photo: '/uploads/main.jpg', value: 75, change: 50 },
      { name: 'Chain', photo: '/uploads/chain.jpg', value: 60, change: 500 },
      { name: 'Loose coin', photo: null, value: 55, change: null },
    ]);
    expect(seen.grewMost).toEqual({ name: 'Chain', more: 50 });
  });

  it('shows the last customers once each, with the amount of their last bill', async () => {
    const names = ['A', 'B', 'C', 'D', null];
    const ids: string[] = [];
    for (const name of names) ids.push(await customer(name));
    for (const [i, id] of ids.entries()) await bill({ customer: id, at: daysAgo(10 - i), total: 100 + i });
    await bill({ customer: ids[1], at: daysAgo(1), total: 5, sip: 3 });
    await bill({ customer: ids[0], at: daysAgo(0), total: 9, status: 'CANCELLED' });
    const { recentCustomers } = await dashboard.overview(who.admin, 7, NOW);
    expect(recentCustomers.map((r) => [r.name, r.amount])).toEqual([['B', 8], ['', 104], ['D', 103], ['C', 102]]);
    expect(recentCustomers[0].at).toBe(daysAgo(1).toISOString());
  });

  it('counts the stock by product, from pieces with a barcode', async () => {
    const many = await product('Many');
    const last = await product('Last');
    const gone = await product('Gone');
    const plain = await product('No barcode');
    await product('No piece');
    const deleted = await product('Deleted', { is_deleted: true });
    await piece(many, 'COUNTER_AVAILABLE');
    await piece(many, 'IN_TRANSIT');
    await piece(last, 'COUNTER_AVAILABLE');
    await sold((await piece(last, 'SOLD')).id, daysAgo(2));
    await piece(gone, 'SOLD');
    await piece(plain, 'MAIN_PURCHASE', own, null);
    await piece(deleted, 'COUNTER_AVAILABLE');
    const seen = await dashboard.overview(who.admin, 30, NOW);
    expect(seen.stock).toEqual({ inStock: 1, low: 1, out: 1 });
    expect(seen.alerts).toEqual([{ kind: 'LAST_PIECE', name: 'Last', at: daysAgo(2).toISOString() }]);
  });

  /** One of everything in each of the two branches */
  const twoBranches = async () => {
    const type = await prisma.schemeType.create({ data: { code: 'T', name: 'T' } });
    for (const [branch, name, total] of [[own, 'Own', 1000], [other, 'Other', 5000]] as const) {
      const c = await customer(`${name} customer`, daysAgo(3));
      const p = await product(`${name} product`);
      await piece(p, 'COUNTER_AVAILABLE', branch);
      await sold((await piece(p, 'SOLD', branch)).id, daysAgo(4));
      const paid = await bill({ customer: c, at: daysAgo(2), total, branch, items: [{ product_id: p, category_name: name, line_total: total }] });
      await prisma.invoicePayment.create({ data: { receipt_number: `R${++n}`, invoice_id: paid.id, customer_id: c, branch_id: branch, amount: total, payment_mode: 'CASH', paid_at: daysAgo(2) } });
      await bill({ customer: c, at: daysAgo(1), total: 1, branch, status: 'PENDING' });
      const scheme = await prisma.scheme.create({
        data: { scheme_number: `N${++n}`, customer_id: c, branch_id: branch, scheme_type_id: type.id, monthly_installment: 100, total_amount_paid: total / 10, opening_source: 'SELF_ENROLLMENT', status: 'ACTIVE' },
      });
      await prisma.schemePayment.create({
        data: { receipt_number: `R${++n}`, scheme_id: scheme.id, customer_id: c, branch_id: branch, installment_number: 1, amount: total / 10, gold_rate_per_gm: 1, gold_weight_credited_gm: 1, payment_mode: 'UPI', paid_at: daysAgo(5) },
      });
    }
    await prisma.websiteInquiry.create({ data: { type: 'CONTACT', name: 'Riya', created_at: daysAgo(6) } });
    await prisma.websiteInquiry.create({ data: { type: 'CONTACT', name: 'Too old', created_at: daysAgo(8) } });
  };

  it('shows a Branch Manager the own branch only, in every part', async () => {
    await twoBranches();
    const seen = await dashboard.overview(who.manager, 30, NOW);
    expect(seen.sales.value).toBe(1000);
    expect(seen.customers).toEqual({ value: 1, change: null });
    expect(seen.kinds[0].value).toBe(1000);
    expect(seen.recentCustomers.map((c) => c.name)).toEqual(['Own customer']);
    expect(seen.topProducts.map((p) => p.name)).toEqual(['Own product']);
    expect(seen.grewMost).toBeNull(); // nothing before to grow from
    expect(seen.stock).toEqual({ inStock: 0, low: 1, out: 0 });
    expect(seen.sip).toEqual({ active: 1, paid: 100 });
    expect(seen.alerts.map((a) => [a.kind, a.name, a.amount])).toEqual([
      ['BILL_WAITING', 'Own customer', 1],
      ['BILL_PAYMENT', 'Own customer', 1000],
      ['NEW_CUSTOMER', 'Own customer', undefined],
      ['LAST_PIECE', 'Own product', undefined],
      ['SIP_PAYMENT', 'Own customer', 100],
      ['ENQUIRY', 'Riya', undefined],
    ]);
    expect((await dashboard.sales(who.manager, '1M', NOW)).points.reduce((s, p) => s + p.value, 0)).toBe(1000);
  });

  it('refuses a Branch Manager without a branch', async () => {
    await expect(dashboard.overview(who.lost, 30, NOW)).rejects.toThrow(ForbiddenException);
    await expect(dashboard.sales(who.lost, '1M', NOW)).rejects.toThrow(ForbiddenException);
  });

  it('shows an Admin all branches, and a Supervisor all but Gold SIP and enquiries', async () => {
    await twoBranches();
    const admin = await dashboard.overview(who.admin, 30, NOW);
    expect(admin.sales.value).toBe(6000);
    expect(admin.customers.value).toBe(2);
    expect(admin.sip).toEqual({ active: 2, paid: 600 });
    expect(admin.alerts).toHaveLength(11);
    const supervisor = await dashboard.overview(who.supervisor, 30, NOW);
    expect(supervisor.sales.value).toBe(6000);
    expect(supervisor.stock).toEqual({ inStock: 0, low: 2, out: 0 });
    expect(supervisor.sip).toBeNull();
    expect(new Set(supervisor.alerts.map((a) => a.kind))).toEqual(new Set(['BILL_WAITING', 'BILL_PAYMENT', 'NEW_CUSTOMER', 'LAST_PIECE']));
  });
});
