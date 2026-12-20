/**
 * Runs the pricing engine against a real, empty PostgreSQL database (all migrations applied):
 *   set TEST_DATABASE_URL to a database whose name contains "test", then run: npx vitest run src/pricing-engine/pricing-db.spec.ts
 * It writes and deletes data, so it refuses any other database.
 */
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma, PricingRuleMethod, PricingRuleType, Role } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('pricing engine on a real database', () => {
  let app: TestingModule;
  let prisma: import('../prisma/prisma.service').PrismaService;
  let rates: import('../rates/rates.service').RatesService;
  let rules: import('./pricing-rules.service').PricingRulesService;
  let engine: import('./pricing-engine.service').PricingEngineService;
  let history: import('./product-price-history.service').ProductPriceHistoryService;
  let setup: import('./price-setup.service').PriceSetupService;
  let invoices: import('../invoices/invoices.service').InvoicesService;
  let bills: import('./bill-price-report.service').BillPriceReportService;
  let scheduler: import('../rates/pricing-scheduler.service').PricingSchedulerService;

  const users: Record<string, { userId: string; role: Role }> = {};
  let branch: string;
  let gold: string;
  let rings: string;
  let ring: string;
  const HOUR = 3600_000;

  beforeAll(async () => {
    if (!/test/i.test(new URL(url!).pathname)) throw new Error('TEST_DATABASE_URL must name a test database');
    process.env.DATABASE_URL = url;
    process.env.SEARCH_WORKER = 'off';
    process.env.PRICING_WORKER = 'off';
    process.env.JWT_SECRET ??= 'test-secret-test-secret-test-secret-1234';
    process.env.JWT_REFRESH_SECRET ??= 'test-refresh-test-refresh-test-refresh-12';
    const { AppModule } = await import('../app.module');
    app = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = app.get((await import('../prisma/prisma.service')).PrismaService);
    rates = app.get((await import('../rates/rates.service')).RatesService, { strict: false });
    rules = app.get((await import('./pricing-rules.service')).PricingRulesService, { strict: false });
    engine = app.get((await import('./pricing-engine.service')).PricingEngineService, { strict: false });
    history = app.get((await import('./product-price-history.service')).ProductPriceHistoryService, { strict: false });
    setup = app.get((await import('./price-setup.service')).PriceSetupService, { strict: false });
    invoices = app.get((await import('../invoices/invoices.service')).InvoicesService, { strict: false });
    bills = app.get((await import('./bill-price-report.service')).BillPriceReportService, { strict: false });
    scheduler = app.get((await import('../rates/pricing-scheduler.service')).PricingSchedulerService, { strict: false });
  });
  afterAll(async () => {
    await prisma?.$disconnect();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE "User","Branch","Category","Product","MetalRate","AuditLog","Customer","BillingConfig","SearchOutbox","Supplier" CASCADE`,
    );
    for (const [key, role] of [['manager', Role.MANAGER], ['price', Role.PRICE_MANAGER], ['admin', Role.ADMIN], ['admin2', Role.ADMIN], ['boss', Role.SUPER_ADMIN], ['cashier', Role.CASHIER]] as const) {
      const u = await prisma.user.create({ data: { name: key, email: `${key}@test.local`, password_hash: 'x', role, mobile: key } });
      users[key] = { userId: u.id, role };
    }
    branch = (await prisma.branch.create({ data: { code: 'T1', name: 'Test', city: 'Vadodara' } })).id;
    for (const key of ['cashier', 'manager']) await prisma.employeeBranch.create({ data: { employee_id: users[key].userId, branch_id: branch, role: users[key].role, assigned_by_admin_id: users.boss.userId } });
    const rate = (material: string, purity: string, value: number, unit: string) =>
      prisma.metalRate.create({ data: { material, purity, rate: value, unit, created_by: users.boss.userId, effective_from: new Date(Date.now() - 48 * HOUR) } });
    gold = (await rate('GOLD', '22K', 120000, '10GM')).id;
    await rate('DIAMOND', 'STANDARD', 80000, 'CT');
    rings = (await prisma.category.create({ data: { name: 'Rings', slug: 'rings' } })).id;
    ring = (await product('R-1', [metal(5), { component_type: 'MAKING', percentage_charge: 10 }])).id;
    engine.invalidateCache();
    await history.record();
  });

  const metal = (weight: number) => ({ component_type: 'METAL' as const, material: 'GOLD', purity: '22K', weight, weight_unit: 'GM' });
  const product = (sku: string, components: Prisma.ProductComponentCreateWithoutProductInput[], extra: object = {}) =>
    prisma.product.create({ data: { sku, name: sku, slug: sku.toLowerCase(), status: 'ACTIVE', category_id: rings, components: { create: components }, ...extra } });
  const price = async (id = ring) => (await engine.calculatePriceBreakup(id)).price;
  const change = (rate: number, by = 'manager', effective_from?: Date) =>
    rates.requestChange({ changes: [{ rate_id: gold, rate }], effective_from: effective_from?.toISOString(), reason: 'market' }, users[by].userId);
  const current = async () => (await prisma.metalRate.findUniqueOrThrow({ where: { id: gold } })).rate;

  describe('rate changes', () => {
    it('applies a small change at once and saves rate, prices and history together', async () => {
      expect(await price()).toBe(67980);
      expect(await change(122000)).toMatchObject({ status: 'APPLIED', needs_approval: false });
      expect(await current()).toBe(122000);
      expect(await price()).toBe(69113);
      const h = await history.history(ring);
      expect(h.changes.map((c) => c.price)).toEqual([69113, 67980]);
      expect(h.last_7_days).toEqual({ low: 67980, high: 69113 });
      expect(await prisma.priceHistory.count({ where: { old_rate: 120000, new_rate: 122000, reason: 'market' } })).toBe(1);
      expect(await prisma.auditLog.count({ where: { action: 'RATE_CHANGED' } })).toBe(1);
      expect(await prisma.searchOutbox.count({ where: { product_id: null } })).toBeGreaterThan(0);
    });

    it('holds a change above 3% until another person approves it', async () => {
      const asked = await change(123601, 'boss');
      expect(asked).toMatchObject({ status: 'PENDING', needs_approval: true });
      expect(await current()).toBe(120000);
      await expect(rates.approveBatch(asked.batch_id, users.boss)).rejects.toThrow('another Admin');
      // Two admins at the same moment: one wins, the rate changes once
      const both = await Promise.allSettled([rates.approveBatch(asked.batch_id, users.admin), rates.approveBatch(asked.batch_id, users.admin2)]);
      expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(await current()).toBe(123601);
      expect(await prisma.priceHistory.count()).toBe(1);
      await expect(rates.rejectBatch(asked.batch_id, users.admin)).rejects.toThrow('already decided');
      // Exactly 3% is still a small change
      expect((await change(127309)).needs_approval).toBe(false);
    });

    it('does not let several small steps in one day avoid the approval', async () => {
      expect((await change(122000)).status).toBe('APPLIED');
      expect((await change(123600)).status).toBe('APPLIED');
      expect(await change(124000)).toMatchObject({ status: 'PENDING', changes: [{ percent: 3.33 }] });
      expect(await current()).toBe(123600);
    });

    it('lets a newer request replace a waiting one, and an asker withdraw', async () => {
      const first = await change(130000);
      const second = await change(131000, 'price');
      await expect(rates.approveBatch(first.batch_id, users.admin)).rejects.toThrow('already decided');
      await expect(rates.rejectBatch(second.batch_id, users.manager)).rejects.toThrow('Only an Admin');
      await rates.rejectBatch(second.batch_id, users.price);
      expect(await current()).toBe(120000);
    });

    it('starts a planned rate at its time, once', async () => {
      const start = new Date(Date.now() + HOUR);
      expect((await change(121000, 'manager', start)).status).toBe('SCHEDULED');
      expect(await rates.applyDue()).toBe(0);
      expect(await current()).toBe(120000);
      const later = new Date(start.getTime() + 1);
      expect((await Promise.all([rates.applyDue(later), rates.applyDue(later)])).some((n) => n === 1)).toBe(true);
      expect(await current()).toBe(121000);
      expect(await prisma.priceHistory.count()).toBe(1);
    });

    it('changes nothing when saving a price fails in the middle', async () => {
      const spy = vi.spyOn(history, 'recordIn').mockRejectedValueOnce(new Error('disk full'));
      await expect(change(122000)).rejects.toThrow('disk full');
      spy.mockRestore();
      expect(await current()).toBe(120000);
      expect(await prisma.rateVersion.count()).toBe(0);
      expect(await prisma.priceHistory.count()).toBe(0);
    });

    it('previews without saving, and refuses a second active rate', async () => {
      const p = await rates.previewChange({ changes: [{ rate_id: gold, rate: 122000 }] });
      expect(p).toMatchObject({ products_changed: 1, examples: [{ sku: 'R-1', old_price: 67980, new_price: 69113 }] });
      expect(await current()).toBe(120000);
      await expect(rates.create({ material: 'gold', purity: '22k', rate: 1, unit: 'GM' }, users.boss.userId)).rejects.toThrow('already has a rate');
      await expect(prisma.metalRate.create({ data: { material: 'Gold', purity: '22K', rate: 1, unit: 'GM', created_by: users.boss.userId } })).rejects.toThrow();
    });

    it('updates 5,000 products in one go', async () => {
      const many = Array.from({ length: 5000 }, (_, i) => ({ id: `m${i}`, sku: `M-${i}`, name: 'x', slug: `m-${i}`, status: 'ACTIVE' as const }));
      await prisma.product.createMany({ data: many });
      await prisma.productComponent.createMany({ data: many.map((m, i) => ({ product_id: m.id, ...metal(1 + i / 1000) })) });
      await history.record();
      const t = Date.now();
      await change(122000);
      expect(Date.now() - t).toBeLessThan(20_000);
      expect(await prisma.productPriceHistory.count()).toBe(2 * 5001);
    }, 60_000);
  });

  describe('rules', () => {
    const ask = (dto: object, by = 'price') =>
      rules.request({ type: PricingRuleType.MAKING, method: PricingRuleMethod.PERCENT, value: 15, reason: 'test rule', ...dto }, users[by]);

    it('starts only after another person approves, and replaces the older rule', async () => {
      const plain = (await product('R-2', [metal(10)])).id;
      expect(await price(plain)).toBe(138432); // default 12%
      const first = await ask({ category_id: rings });
      expect(await price(plain)).toBe(138432);
      await rules.approve(first.id, users.admin);
      expect(await price(plain)).toBe(142140); // 15%
      expect(await price()).toBe(67980); // the product's own 10% wins

      const second = await ask({ category_id: rings, value: 8 }, 'admin');
      await expect(rules.approve(second.id, users.admin)).rejects.toThrow('another Admin');
      await rules.approve(second.id, users.boss);
      expect(await price(plain)).toBe(133488);
      expect((await rules.list()).map((r) => [r.value, r.state])).toEqual([[8, 'ACTIVE'], [15, 'ENDED']]);
      expect((await history.history(plain)).changes.map((c) => c.price)).toEqual([133488, 142140]);
    });

    it('brings the permanent rule back after a temporary one, also while the server slept', async () => {
      const plain = (await product('R-2', [metal(10)])).id;
      await rules.approve((await ask({ material: 'GOLD', purity: '22K' })).id, users.admin);
      const offer = await ask({ material: 'GOLD', purity: '22K', value: 5, ends_at: new Date(Date.now() + HOUR).toISOString() });
      await rules.approve(offer.id, users.admin);
      expect(await price(plain)).toBe(129780);
      await expect(
        rules.approve((await ask({ material: 'GOLD', purity: '22K', value: 6, ends_at: new Date(Date.now() + 2 * HOUR).toISOString() })).id, users.admin),
      ).rejects.toThrow('already covers these dates');
      await prisma.pricingRule.update({ where: { id: offer.id }, data: { starts_at: new Date(Date.now() - 2000), ends_at: new Date(Date.now() - 1000) } });
      await prisma.searchOutbox.deleteMany();
      await scheduler.tick();
      expect(await price(plain)).toBe(142140);
      expect(await prisma.searchOutbox.count()).toBe(1);
    });

    it('applies GST and discount rules, and stops a rule with approval', async () => {
      await rules.approve((await ask({ type: 'GST', value: 5, category_id: rings })).id, users.admin);
      expect(await price()).toBe(69300);
      const discount = await ask({ type: 'DISCOUNT', discount_on: 'MAKING', value: 50 });
      await rules.approve(discount.id, users.admin);
      expect(await price()).toBe(66150);
      await rules.requestStop(discount.id, users.price, 'offer over');
      expect(await price()).toBe(66150);
      await rules.approve(discount.id, users.admin);
      expect(await price()).toBe(69300);
    });

    it('refuses rules that make no sense', async () => {
      await expect(ask({ value: 101 })).rejects.toThrow('above 100');
      await expect(ask({ type: 'GST', method: 'FIXED' })).rejects.toThrow('percentage');
      await expect(ask({ purity: '22K' })).rejects.toThrow('Choose the metal');
      await expect(ask({ product_id: ring, category_id: rings })).rejects.toThrow('cannot also have');
      await expect(ask({ ends_at: new Date(Date.now() - HOUR).toISOString() })).rejects.toThrow('after the start');
      await expect(ask({ category_id: 'nope' })).rejects.toThrow('not found');
    });
  });

  it('gives no price when a diamond quality has no rate, instead of using another one', async () => {
    const id = (await product('D-1', [metal(5), { component_type: 'DIAMOND', purity: 'VS-GH', weight: 0.25, weight_unit: 'CT' }])).id;
    expect(await engine.calculatePriceBreakup(id)).toMatchObject({ price: 0, rate_missing: expect.stringContaining('Diamond VS-GH price is not set') });
    await rates.create({ material: 'DIAMOND', purity: 'VS-GH', rate: 60000, unit: 'CT' }, users.boss.userId);
    expect((await engine.calculatePriceBreakup(id)).price_breakup.diamond).toBe(15000);
    expect((await rates.findPublic()).map((r) => r.purity)).not.toContain('STANDARD');
  });

  it('counts the price in force when the 7 days began, not older ones', async () => {
    await prisma.productPriceHistory.deleteMany();
    const at = (days: number, p: number) => ({ product_id: ring, price: p, created_at: new Date(Date.now() - days * 24 * HOUR) });
    await prisma.productPriceHistory.createMany({ data: [at(20, 10), at(8, 500), at(3, 700), at(1, 600)] });
    expect((await history.history(ring)).last_7_days).toEqual({ low: 500, high: 700 });
  });

  describe('price setup from the ERP sheet', () => {
    const sheet = (sku: string, metadata: object, extra: object = {}) => product(sku, [], { name: '22K Ring', metadata, ...extra });

    it('reports, saves only what was chosen, and can be undone', async () => {
      await sheet('S-1', { 'Net Wt': '5', 'Labour Rate': 850, 'Labour Amt': 4250, 'To Day Tot. Sales Amt': '66,177.50' });
      await sheet('S-2', { 'Net Wt': '5', 'Labour Amt': 3000, 'Oth. Amt': 500, 'To Day Tot. Sales Amt': 20000 });
      await sheet('S-3', { 'Net Wt': '5' });
      await sheet('S-4', { 'Net Wt': '0' });
      await sheet('S-5', { 'Net Wt': '5' }, { name: 'Ring', description: 'made of 22 Karat gold' });
      const before = await setup.report();
      expect(before.summary).toEqual({ ready: 2, check: 2, missing: 1, already_set: 1 });
      const row = (sku: string) => before.rows.find((r) => r.sku === sku)!;
      expect(row('S-1')).toMatchObject({ status: 'READY', making: 'Rs 850 per gram', making_source: 'SHEET', price: 66178, difference: 1 });
      expect(row('S-2')).toMatchObject({ status: 'CHECK', making: 'Rs 3000', price: 65405, other_charges: 500 });
      expect(row('S-3')).toMatchObject({ status: 'READY', making_source: 'DEFAULT', price: 69216 });
      expect(row('S-4')).toMatchObject({ status: 'MISSING', price: null });
      expect(row('S-5')).toMatchObject({ status: 'CHECK' });
      expect(await prisma.productComponent.count()).toBe(2); // the report saved nothing

      await expect(setup.apply([row('S-4').product_id], users.admin)).rejects.toThrow('S-4');
      const chosen = [row('S-1').product_id, row('S-3').product_id, ring];
      const run = await setup.apply(chosen, users.admin);
      expect(run).toMatchObject({ products: 2, prices_changed: 2 });
      expect(await price(row('S-1').product_id)).toBe(66178);
      expect(await price(row('S-3').product_id)).toBe(69216);
      await expect(setup.apply(chosen, users.admin)).rejects.toThrow('already have');

      expect(await setup.undo(run.batch_id, users.admin)).toMatchObject({ products: 2 });
      expect(await price(row('S-1').product_id)).toBe(0);
      expect(await price()).toBe(67980);
      expect((await setup.report()).runs).toMatchObject([{ batch_id: run.batch_id, undone: true }]);
    });
  });

  describe('bills', () => {
    const bill = (by: string, item: object, extra: object = {}) =>
      invoices.createInvoice(users[by], {
        branch_id: branch, customer_phone: '9898012345', customer_name: 'Test', payment_mode: 'CASH',
        items: [{ product_id: ring, item_name: 'R-1', net_weight_gm: 5, ...item }], ...extra,
      } as never);
    it('does not let a cashier bill a tagged piece at a lower weight, but a manager may with a reason', async () => {
      const supplier = await prisma.supplier.create({ data: { name: 'S', code: 'S1' } });
      const inward = await prisma.purchaseInwardVoucher.create({
        data: {
          voucher_number: 'V1', branch_id: branch, supplier_id: supplier.id, supplier_bill_number: '1', supplier_bill_date: new Date(),
          created_by_id: users.boss.userId, lines: { create: { line_no: 1, item_name: 'R-1' } },
        },
        include: { lines: true },
      });
      const piece = await prisma.jewelleryPiece.create({
        data: {
          piece_code: 'P1', purchase_inward_id: inward.id, purchase_inward_line_id: inward.lines[0].id, product_id: ring, item_name: 'R-1',
          net_gold_weight_gm: 5, actual_net_weight_gm: 5, gross_weight_gm: 5.2, current_status: 'PENDING_BILLING', current_branch_id: branch,
        },
      });
      const light = { product_id: undefined, piece_id: piece.id, net_weight_gm: 4, purity: '18K', quantity: 9 };
      const asCashier = await engine.previewLineItemsWithPieces([{ ...light, item_name: 'R-1' }], { actorRole: 'CASHIER' });
      expect(asCashier.grossBillTotal).toBe(67980);
      await expect(bill('manager', { piece_id: piece.id, net_weight_gm: 4 })).rejects.toThrow('net weight was changed by hand');
      expect((await bill('cashier', light)).data.totalAmount).toBe(67980);
    });

    it('ignores every price typed by a cashier, but not an allowed discount', async () => {
      const res = await bill('cashier', { rate_per_gm: 1, making_charge: 0, stone_charge: 0, gst_rate: 0 });
      expect(res.data.totalAmount).toBe(67980);
      await expect(bill('cashier', {}, { discount_percent: 6 })).rejects.toThrow('exceeds Cashier limit');
      expect((await bill('cashier', {}, { discount_percent: 5 })).data.totalAmount).toBe(64581);
    });

    it('lets a manager change a price with a reason, and reports it', async () => {
      await expect(bill('manager', { making_charge: 3000 })).rejects.toThrow('write the reason');
      const res = await bill('manager', { making_charge: 3000, gst_rate: 0, override_reason: 'Regular customer' });
      expect(res.data.totalAmount).toBe(64890); // 63000 + 3% GST: the typed GST is not used
      await bill('cashier', {});
      const report = await bills.report(users.admin, new Date(Date.now() - HOUR), new Date(Date.now() + HOUR));
      expect(report.summary).toMatchObject({ items: 2, different: 1 });
      expect(report.rows[0]).toMatchObject({ calculated_total: 67980, billed_total: 64890, difference: -3090, typed_changes: ['making charge'], reason: 'Regular customer' });
    });

    it('never changes a finished bill when rates or rules change, and locks its price details', async () => {
      const { data } = await bill('cashier', {});
      await change(122000);
      const item = await prisma.jewelleryInvoiceItem.findFirstOrThrow({ where: { invoice_id: data.id } });
      expect(item).toMatchObject({ rate_per_gm: 12000, line_total: 67980, pricing_snapshot: { rate_per_gm: 12000, line_total: 67980, engine: 2 } });
      await expect(prisma.jewelleryInvoiceItem.update({ where: { id: item.id }, data: { pricing_snapshot: { line_total: 1 } } })).rejects.toThrow('cannot be changed');
      expect((await bill('cashier', {})).data.totalAmount).toBe(69113);
    });

    it('does not count an approved discount rule against the cashier limit', async () => {
      const r = await rules.request({ type: 'DISCOUNT', method: 'PERCENT', value: 10, discount_on: 'TOTAL', reason: 'festival' }, users.price);
      await rules.approve(r.id, users.admin);
      expect((await bill('cashier', {})).data).toMatchObject({ totalAmount: 61182, discountAmount: 6600 });
    });

    it('stops a bill when the rate is missing', async () => {
      await expect(bill('cashier', { product_id: undefined, purity: '20K' })).rejects.toThrow('Gold 20K price is not set');
    });

    describe('pending bills', () => {
      const pending = async (ageHours: number) => {
        const { data } = await bill('cashier', {});
        // A pending bill as the sales executive screen leaves it
        await prisma.invoicePayment.deleteMany({ where: { invoice_id: data.id } });
        await prisma.jewelleryInvoice.update({ where: { id: data.id }, data: { is_finalized: false, status: 'PENDING', finalized_at: null } });
        const item = await prisma.jewelleryInvoiceItem.findFirstOrThrow({ where: { invoice_id: data.id } });
        const priced_at = new Date(Date.now() - ageHours * HOUR).toISOString();
        await prisma.jewelleryInvoiceItem.update({ where: { id: item.id }, data: { pricing_snapshot: { ...(item.pricing_snapshot as object), priced_at } } });
        return data.id;
      };
      const finish = (id: string, items?: object[]) => invoices.finalizePendingInvoice(users.cashier, id, { payment_mode: 'CASH', items } as never);

      it('keeps the old price for 24 hours, then uses the new rate', async () => {
        const [fresh, old, oldTyped] = [await pending(23), await pending(25), await pending(25)];
        await change(122000);
        const preview = await engine.previewLineItemsWithPieces([{ product_id: ring, item_name: 'R-1', net_weight_gm: 5 }], { actorRole: 'CASHIER', pendingInvoiceId: fresh });
        expect(preview.grossBillTotal).toBe(67980);
        expect((await finish(fresh)).data.totalAmount).toBe(67980);
        expect((await finish(old)).data.totalAmount).toBe(69113);
        // The screen sends the old values back; they do not keep the old price alive
        expect((await finish(oldTyped, [{ product_id: ring, item_name: 'R-1', net_weight_gm: 5, rate_per_gm: 12000, making_charge: 6000 }])).data.totalAmount).toBe(69113);
      });
    });
  });
});
