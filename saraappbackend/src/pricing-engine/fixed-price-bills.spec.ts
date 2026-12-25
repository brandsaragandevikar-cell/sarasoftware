import { CounterOutwardItemStatus, CounterOutwardStatus, InvoiceStatus, PaymentMode, PieceStatus, Role, Status } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { BarcodeDeptService } from '../barcode-dept/barcode-dept.service';
import { buildJewelleryInvoicePdf } from '../invoices/invoice-pdf.util';
import { InvoicesService } from '../invoices/invoices.service';
import { StaffService } from '../staff/staff.service';
import { splitFixedPrice } from './fixed-price.util';
import { PricingEngineService } from './pricing-engine.service';

/** Bills, quotations and tags of a Fixed product: the typed price, GST included, whatever the weight or the rate. */
const component = (extra: object) => ({ component_type: 'METAL', material: 'SILVER', weight: 25, weight_unit: 'GM', ...extra });
const fixedProduct = (price = 1030) => ({
  id: 'p1', sku: 'SVR-101', name: 'Silver Idol', category_id: null, net_weight: 25,
  components: [component({ purity: 'FIXED', fixed_charge: price }), { component_type: 'MAKING', percentage_charge: 10 }, { component_type: 'STONE', fixed_charge: 500 }],
});
const piece = (product: object = fixedProduct()) => ({
  id: 'pc1', piece_code: 'PC1', barcode: 'B1', item_name: 'Silver Idol', material: 'SILVER', purity: '92.5', product_id: 'p1', product,
  gross_weight_gm: 25, net_gold_weight_gm: 25, stone_weight_gm: 0, diamond_weight_ct: 0, making_charge_pct: 12, stone_charge: 200,
  current_status: PieceStatus.PENDING_BILLING as PieceStatus, current_branch_id: 'br', is_blocked_for_billing: false, pending_invoice_id: null as string | null,
  purchase_inward: { voucher_number: 'V1' }, purchase_inward_line: { pieces_count: 1 },
});

function setup({ product = fixedProduct() as any, gst = 3, saved = [] as any[], rules = [] as any[] } = {}) {
  const thePiece = piece(product);
  const outward = {
    id: 'co', voucher_number: 'CO-1', branch_id: 'br', counter_id: 'c', sales_executive_id: null, status: CounterOutwardStatus.HANDED_OVER,
    items: [{ id: 'oi', piece_id: 'pc1', item_status: CounterOutwardItemStatus.WITH_CASHIER, cashier_receipt_confirmed: true, piece: thePiece }],
  };
  let stored: any = null;
  const save = ({ data }: any) => {
    const items = data.items?.create ?? stored?.items ?? [];
    stored = { ...stored, ...data, id: 'inv', branch_id: 'br', customer_id: 'cu', branch: { id: 'br', code: 'B' }, payments: [], items: items.map((i: any) => ({ created_at: new Date(), ...i })) };
    return Promise.resolve(stored);
  };
  const prisma: any = {
    metalRate: { findMany: vi.fn().mockResolvedValue([{ id: 'r', material: 'SILVER', purity: '92.5', rate: 100, unit: 'GM', effective_from: new Date(0) }]) },
    purityMaster: { findMany: vi.fn().mockResolvedValue([]) },
    pricingRule: { findMany: vi.fn().mockResolvedValue(rules) },
    category: { findMany: vi.fn().mockResolvedValue([]) },
    billingConfig: {
      findFirst: vi.fn().mockImplementation(async () => ({ branch_id: 'br', default_gst_rate: gst, rounding_mode: 'NEAREST_RUPEE', default_making_charge_pct: 12, cashier_max_discount_pct: 5 })),
    },
    product: { findUnique: vi.fn().mockResolvedValue(product), findFirst: vi.fn().mockResolvedValue(product), findMany: vi.fn().mockResolvedValue([product]), update: vi.fn() },
    productComponent: { findMany: vi.fn().mockResolvedValue(product.components) },
    jewelleryPiece: { findUnique: vi.fn().mockResolvedValue(thePiece), findMany: vi.fn().mockResolvedValue([thePiece]) },
    jewelleryInvoiceItem: { findMany: vi.fn().mockResolvedValue(saved) },
    employeeBranch: { findMany: vi.fn().mockResolvedValue([{ branch_id: 'br' }]) },
    branch: { findUnique: vi.fn().mockResolvedValue({ id: 'br', code: 'B', status: Status.ACTIVE }) },
    customer: { findFirst: vi.fn().mockResolvedValue({ id: 'cu', phone: '+919898045120' }), findUnique: vi.fn() },
    sellingCounterOutwardVoucher: { findUnique: vi.fn().mockResolvedValue(outward), update: vi.fn() },
    sellingCounterOutwardItem: { updateMany: vi.fn() },
    jewelleryInvoice: { count: vi.fn().mockResolvedValue(0), findUnique: vi.fn().mockImplementation(async () => stored), create: vi.fn().mockImplementation(save), update: vi.fn().mockImplementation(save) },
    invoicePayment: { count: vi.fn().mockResolvedValue(0) },
    documentSeries: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({ prefix: 'INV', padding: 5 }) },
    productBranch: { findUnique: vi.fn().mockResolvedValue(null), update: vi.fn() },
    stockLedgerEntry: { create: vi.fn() },
    auditLog: { create: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  prisma.jewelleryInvoiceItem.deleteMany = vi.fn();
  prisma.jewelleryPiece.update = vi.fn().mockResolvedValue({ ...thePiece, product });
  prisma.jewelleryPiece.findFirst = vi.fn().mockResolvedValue(null);
  prisma.$transaction = vi.fn(async (run: any) => run(prisma));
  const engine = new PricingEngineService(prisma);
  return { prisma, engine, thePiece, stored: () => stored, setStored: (v: any) => (stored = v) };
}
const line = { piece_id: 'pc1', item_name: 'Silver Idol' };
const preview = (s: ReturnType<typeof setup>, item: object = {}, options: object = {}) =>
  s.engine.previewLineItemsWithPieces([{ ...line, ...item }], { actorRole: 'CASHIER', ...options });

describe('splitFixedPrice', () => {
  it('the parts always add up, and a % discount never goes above its %', () => {
    for (const gst of [0, 3, 5, 18]) {
      for (const price of [1, 50, 999, 1000, 1030, 1030.5, 123457]) {
        for (const typed of [{}, { percent: 5 }, { percent: 100 }, { amount: 30 }, { amount: 1e9 }]) {
          const s = splitFixedPrice(price, gst, typed);
          expect(s.subtotal - s.discount + s.gst).toBeCloseTo(s.total, 6);
          expect(s.total).toBeGreaterThanOrEqual(0);
          if (typed.percent && s.subtotal) expect((s.typed_discount / s.subtotal) * 100).toBeLessThanOrEqual(typed.percent + 1e-6);
        }
      }
    }
  });
});

describe('a Fixed product on a bill', () => {
  it('costs the typed price, without rate, making, stones or a discount rule', async () => {
    const rule = { id: 'd', type: 'DISCOUNT', method: 'PERCENT', value: 10, discount_on: 'TOTAL', product_id: null, category_id: null, material: null, purity: null, branch_id: null, starts_at: new Date(0), ends_at: null, status: 'APPROVED' };
    const result = await preview(setup({ rules: [rule] }));
    expect(result.grossBillTotal).toBe(1030);
    expect(result.items[0]).toMatchObject({ metal_value: 1000, gst_amount: 30, making_charge: 0, stone_charge: 0, discount_amount: 0, rate_source: 'FIXED_PRICE', fixed_price: 1030 });
  });

  it('keeps the price when GST changes, and ignores a rate or making typed by a manager', async () => {
    const result = await preview(setup({ gst: 5 }), { rate_per_gm: 999, making_charge: 999, stone_charge: 999 }, { actorRole: 'MANAGER' });
    expect(result.items[0]).toMatchObject({ metal_value: 981, gst_amount: 49, line_total: 1030, typed_changes: [] });
  });

  it('takes a discount off the price including GST', async () => {
    const result = await preview(setup(), { discount_amount: 30 });
    expect(result.items[0]).toMatchObject({ metal_value: 1000, discount_amount: 29, gst_amount: 29, line_total: 1000 });
  });

  it('is refused when the price is not set', async () => {
    await expect(preview(setup({ product: fixedProduct(0) }))).rejects.toThrow('Silver Idol: The fixed price is not set');
  });

  it('a product sold by weight is priced as before', async () => {
    const product = { ...fixedProduct(), components: [component({ purity: '92.5' }), { component_type: 'MAKING', percentage_charge: 10 }] };
    const result = await preview(setup({ product }));
    expect(result.items[0]).toMatchObject({ metal_value: 2500, making_charge: 250, stone_charge: 200, line_total: 3039 });
    expect(result.items[0].fixed_price).toBeUndefined();
  });

  it('a pending bill keeps the old fixed price for 24 hours', async () => {
    const saved = (hours: number) => {
      const at = new Date(Date.now() - hours * 3600_000);
      return [{ ...line, material: 'SILVER', purity: '92.5', quantity: 1, net_weight_gm: 25, rate_per_gm: 0, making_charge: 0, stone_charge: 0, discount_amount: 0, gst_rate: 3, created_at: at, pricing_snapshot: { priced_at: at.toISOString(), fixed_price: 900, calculated_total: 900 } }];
    };
    expect((await preview(setup({ saved: saved(23) }), {}, { pendingInvoiceId: 'inv' })).grossBillTotal).toBe(900);
    expect((await preview(setup({ saved: saved(25) }), {}, { pendingInvoiceId: 'inv' })).grossBillTotal).toBe(1030);
  });

  it('saves the bill, holds the cashier to the limit, and does not lose the discount when finalized', async () => {
    const s = setup();
    const invoices = new InvoicesService(s.prisma, { recordEntry: vi.fn() } as never, undefined, undefined, s.engine);
    const cashier = { userId: 'cs', role: Role.CASHIER };
    const bill = (item: object, extra: object = {}) =>
      invoices.createInvoice(cashier, { branch_id: 'br', selling_counter_outward_id: 'co', customer_phone: '9898045120', payment_mode: PaymentMode.CASH, items: [{ ...line, net_weight_gm: 25, ...item }], ...extra } as never);

    await expect(bill({ discount_amount: 60 })).rejects.toThrow('exceeds Cashier limit');
    expect((await bill({}, { discount_percent: 5 })).data.totalAmount).toBe(979);
    const { data } = await bill({ discount_amount: 30 });
    expect(data).toMatchObject({ totalAmount: 1000, discountAmount: 29, gstAmount: 29 });
    expect(data.items[0]).toMatchObject({ discountInput: 30, fixedPrice: 1030, lineTotal: 1000 });

    // The same bill waiting for payment: finalizing prices it again from what was saved
    s.setStored({ ...s.stored(), status: InvoiceStatus.PENDING, is_finalized: false, selling_counter_outward_id: 'co', scheme_id: null, scheme_redeemed_amount: 0, discount_applied_by_id: 'cs' });
    s.thePiece.pending_invoice_id = 'inv';
    const done = await invoices.finalizePendingInvoice(cashier, 'inv', { payment_mode: PaymentMode.CASH } as never);
    expect(done.data).toMatchObject({ totalAmount: 1000, discountAmount: 29 });
  });

  it('prints Fixed instead of a rate', () => {
    const pdf = buildJewelleryInvoicePdf({
      invoiceNumber: 'I', purchasedAt: new Date(0), status: 'PAID', printCount: 1, branchName: 'M', branchCode: 'M', customerName: 'T', customerPhone: '-',
      subtotal: 1000, makingChargesTotal: 0, stoneChargesTotal: 0, discountAmount: 0, gstAmount: 30, roundingAmount: 0, schemeRedeemedAmount: 0, totalAmount: 1030, amountPaid: 1030, balanceDue: 0, totalGoldWeightGm: 0, payments: [],
      items: [{ itemName: 'Idol', material: 'SILVER', purity: 'FIXED', grossWeightGm: 25, netWeightGm: 25, ratePerGm: 0, isFixedPrice: true, makingCharge: 0, stoneCharge: 0, discountAmount: 0, gstRate: 3, gstAmount: 30, lineTotal: 1030 }],
    }).toString('utf8');
    expect(pdf).toMatch(/Idol .* - +25\.000 +Fixed +- +30 +INR 1030/);
  });
});

describe('a Fixed product at the barcode desk', () => {
  const desk = (s: ReturnType<typeof setup>) =>
    new BarcodeDeptService(s.prisma, { serializePiece: (p: object) => p, recordEntry: vi.fn() } as never, s.engine);

  it('the list shows the fixed price', async () => {
    const res = await desk(setup()).listBarcodePieces({ role: Role.ADMIN });
    expect(res.data[0].livePrice).toBe(1030);
  });

  it('tagging and weight correction keep the fixed price', async () => {
    const s = setup();
    s.thePiece.current_status = PieceStatus.MAIN_BARCODE;
    s.prisma.product.create = vi.fn();
    const res = await desk(s).tagPiece({ userId: 'u', role: Role.BARCODE_OPERATOR }, 'pc1', { actual_gross_weight_gm: 25.01, actual_net_weight_gm: 25.01 } as never);
    expect(res.data.livePrice).toBe(1030);
    await desk(s).correctWeight({ userId: 'u', role: Role.SUPERVISOR }, 'pc1', { corrected_gross_weight_gm: 24, corrected_net_weight_gm: 24, reason: 'scale' } as never);
    const changes = s.prisma.product.update.mock.calls.map(([a]: any) => a.data.components).filter(Boolean);
    expect(changes).toHaveLength(2);
    for (const c of changes) expect(Object.keys(c)).toEqual(['updateMany']);
    expect(changes[1].updateMany.data).toEqual({ weight: 24, weight_unit: 'GM' });
  });
});

describe('quotation by product code', () => {
  const quote = (s: ReturnType<typeof setup>, extra: object = {}) =>
    new StaffService(s.prisma, s.engine).calculateQuotation({ customer_name: 'T', customer_phone: '9898045120', product_sku: 'svr-101', ...extra }, 'S', Role.SALES_EXECUTIVE);

  it('gives the fixed price, less a typed discount', async () => {
    expect((await quote(setup())).data).toMatchObject({ fixedPrice: true, product: { name: 'Silver Idol' }, breakup: { taxableSubtotal: 1000, gstAmount: 30, finalPayableTotal: 1030 } });
    expect((await quote(setup(), { discount_amount: 30 })).data.breakup.finalPayableTotal).toBe(1000);
  });

  it('gives a product sold by weight its catalogue price', async () => {
    const product = { ...fixedProduct(), components: [component({ purity: '92.5' }), { component_type: 'MAKING', percentage_charge: 10 }] };
    expect((await quote(setup({ product }))).data).toMatchObject({ fixedPrice: false, breakup: { goldValue: 2500, makingCharge: 250, finalPayableTotal: 2833 } });
  });

  it('refuses an unknown code and a product without a price', async () => {
    const s = setup();
    s.prisma.product.findFirst.mockResolvedValue(null);
    await expect(quote(s)).rejects.toThrow('No product with code svr-101');
    await expect(quote(setup({ product: fixedProduct(0) }))).rejects.toThrow('The fixed price is not set');
  });
});
