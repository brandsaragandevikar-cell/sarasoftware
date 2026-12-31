import { Injectable } from '@nestjs/common';
import { InvoiceStatus, PaymentStatus, Prisma, Role, SchemeStatus, WebsiteInquiryStatus } from '@prisma/client';
import { type BranchActor, getAuthorizedBranchIds } from '../common/utils/branch-access.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  changePct,
  type ItemKind,
  itemKind,
  type PeriodDays,
  periodWindow,
  rangeStart,
  type SalesDay,
  type SalesPoint,
  salesPoints,
  type SalesRange,
} from './dashboard.util';

export interface Figure {
  value: number;
  /** In percent against the same number of days before; null when there was nothing before */
  change: number | null;
}

export type AlertKind = 'LAST_PIECE' | 'NEW_CUSTOMER' | 'BILL_PAYMENT' | 'SIP_PAYMENT' | 'BILL_WAITING' | 'ENQUIRY';

export interface DashboardAlert {
  kind: AlertKind;
  name: string;
  amount?: number;
  at: string;
}

export interface DashboardOverview {
  days: PeriodDays;
  sales: Figure;
  orders: Figure;
  average: Figure;
  customers: Figure;
  kinds: Array<{ name: ItemKind; value: number }>;
  grewMost: { name: string; more: number } | null;
  recentCustomers: Array<{ name: string; amount: number; at: string }>;
  topProducts: Array<{ name: string; photo: string | null; value: number; change: number | null }>;
  stock: { inStock: number; low: number; out: number };
  sip: { active: number; paid: number } | null;
  alerts: DashboardAlert[];
}

/** The branches a person may see; null means all */
type Branches = string[] | null;
type Period = ReturnType<typeof periodWindow>;

const ALERT_DAYS = 7;
const ALERTS = 20;

const money = (value: number) => Math.round(value * 100) / 100;

/** A time for a column without time zone, which holds UTC: right whatever the database is set to */
const utc = (when: Date) => Prisma.sql`(${when.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
const inBranches = (column: string, branches: Branches) =>
  branches ? Prisma.sql`AND ${Prisma.raw(column)} = ANY(${branches}::text[])` : Prisma.empty;

/** A sale is a finished bill that was not cancelled or returned */
const isSale = (branches: Branches) =>
  Prisma.sql`inv.is_finalized AND inv.status IN ('PAID', 'PARTIALLY_PAID') ${inBranches('inv.branch_id', branches)}`;
/** The bill keeps what is left to pay; the part paid with Gold SIP belongs to the value of the jewellery too */
const VALUE = Prisma.sql`(inv.total_amount + inv.scheme_redeemed_amount)`;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** As in the list of bills: Admins and the Supervisor see all branches, a Branch Manager the assigned ones */
  private branchesOf(actor: BranchActor): Promise<Branches> {
    return actor.role === Role.SUPERVISOR ? Promise.resolve(null) : getAuthorizedBranchIds(this.prisma, actor);
  }

  async sales(actor: BranchActor, range: SalesRange, now = new Date()): Promise<{ range: SalesRange; points: SalesPoint[] }> {
    const branches = await this.branchesOf(actor);
    const days = await this.prisma.$queryRaw<SalesDay[]>`
      SELECT to_char(inv.purchased_at + interval '330 minutes', 'YYYY-MM-DD') AS day, sum(${VALUE})::float8 AS value, count(*)::int AS orders
      FROM "JewelleryInvoice" inv
      WHERE ${isSale(branches)} AND inv.purchased_at >= ${utc(rangeStart(range, now))} AND inv.purchased_at <= ${utc(now)}
      GROUP BY 1`;
    return { range, points: salesPoints(days, range, now) };
  }

  async overview(actor: BranchActor, days: PeriodDays, now = new Date()): Promise<DashboardOverview> {
    const branches = await this.branchesOf(actor);
    const period = periodWindow(days, now);
    // The server refuses the scheme reports and the enquiries to a Supervisor, so they are not here either
    const all = actor.role !== Role.SUPERVISOR;
    const [totals, customers, items, recentCustomers, topProducts, stock, sip, alerts] = await Promise.all([
      this.totals(branches, period),
      this.customers(branches, period),
      this.items(branches, period),
      this.recentCustomers(branches),
      this.topProducts(branches, period),
      this.stock(branches),
      all ? this.goldSip(branches) : null,
      this.alerts(branches, all, now),
    ]);
    return { days, ...totals, customers, ...items, recentCustomers, topProducts, stock, sip, alerts };
  }

  private async totals(branches: Branches, { from, to, before }: Period) {
    const [row] = await this.prisma.$queryRaw<Array<{ value: number; orders: number; value_before: number; orders_before: number }>>`
      SELECT coalesce(sum(${VALUE}) FILTER (WHERE inv.purchased_at >= ${utc(from)}), 0)::float8 AS value,
             (count(*) FILTER (WHERE inv.purchased_at >= ${utc(from)}))::int AS orders,
             coalesce(sum(${VALUE}) FILTER (WHERE inv.purchased_at < ${utc(from)}), 0)::float8 AS value_before,
             (count(*) FILTER (WHERE inv.purchased_at < ${utc(from)}))::int AS orders_before
      FROM "JewelleryInvoice" inv
      WHERE ${isSale(branches)} AND inv.purchased_at >= ${utc(before)} AND inv.purchased_at <= ${utc(to)}`;
    const average = row.orders ? row.value / row.orders : 0;
    const averageBefore = row.orders_before ? row.value_before / row.orders_before : 0;
    return {
      sales: { value: money(row.value), change: changePct(row.value, row.value_before) },
      orders: { value: row.orders, change: changePct(row.orders, row.orders_before) },
      average: { value: money(average), change: changePct(average, averageBefore) },
    };
  }

  /** All customers; of a branch: those with a bill, a scheme or their preferred branch there */
  private customerWhere(branches: Branches): Prisma.CustomerWhereInput {
    if (!branches) return {};
    const there = { branch_id: { in: branches } };
    return {
      OR: [
        { preferred_branch_id: { in: branches } },
        { invoices: { some: { ...there, status: { not: InvoiceStatus.CANCELLED } } } },
        { schemes: { some: there } },
      ],
    };
  }

  private async customers(branches: Branches, { from }: Period): Promise<Figure> {
    const where = this.customerWhere(branches);
    const [value, added] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.count({ where: { AND: [where, { created_at: { gte: from } }] } }),
    ]);
    return { value, change: changePct(value, value - added) };
  }

  /** Sales by kind of jewellery, and the category that grew most */
  private async items(branches: Branches, { from, to, before }: Period) {
    const rows = await this.prisma.$queryRaw<Array<{ material: string | null; ct: number; category: string | null; now: number; before: number }>>`
      SELECT i.material, (CASE WHEN i.diamond_weight_ct > 0 THEN 1 ELSE 0 END)::int AS ct, i.category_name AS category,
             coalesce(sum(i.line_total) FILTER (WHERE inv.purchased_at >= ${utc(from)}), 0)::float8 AS now,
             coalesce(sum(i.line_total) FILTER (WHERE inv.purchased_at < ${utc(from)}), 0)::float8 AS before
      FROM "JewelleryInvoiceItem" i JOIN "JewelleryInvoice" inv ON inv.id = i.invoice_id
      WHERE ${isSale(branches)} AND inv.purchased_at >= ${utc(before)} AND inv.purchased_at <= ${utc(to)}
      GROUP BY 1, 2, 3`;
    const kinds = (['Gold', 'Diamond', 'Silver', 'Other'] as const).map((name) => ({
      name,
      value: money(rows.filter((r) => itemKind(r.material, r.ct) === name).reduce((sum, r) => sum + r.now, 0)),
    }));

    const more = new Map<string, number>();
    for (const r of rows) if (r.category) more.set(r.category, (more.get(r.category) ?? 0) + r.now - r.before);
    const [best] = [...more].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // Without sales before, every category "grew"; that says nothing
    const grew = best && best[1] > 0 && rows.some((r) => r.before > 0);
    return { kinds, grewMost: grew ? { name: best[0], more: money(best[1]) } : null };
  }

  private async recentCustomers(branches: Branches) {
    const rows = await this.prisma.$queryRaw<Array<{ name: string | null; amount: number; at: Date }>>`
      SELECT c.full_name AS name, last.amount, last.at
      FROM (
        SELECT DISTINCT ON (inv.customer_id) inv.customer_id, ${VALUE}::float8 AS amount, inv.purchased_at AS at
        FROM "JewelleryInvoice" inv WHERE ${isSale(branches)}
        ORDER BY inv.customer_id, inv.purchased_at DESC, inv.id
      ) last JOIN "Customer" c ON c.id = last.customer_id
      ORDER BY last.at DESC, c.id LIMIT 4`;
    return rows.map((r) => ({ name: r.name ?? '', amount: money(r.amount), at: r.at.toISOString() }));
  }

  /** By product; an item that is not linked to a product counts under its name on the bill */
  private async topProducts(branches: Branches, { from, to, before }: Period) {
    const rows = await this.prisma.$queryRaw<Array<{ product_id: string | null; item: string | null; now: number; before: number | null }>>`
      SELECT i.product_id, CASE WHEN i.product_id IS NULL THEN i.item_name END AS item,
             sum(i.line_total) FILTER (WHERE inv.purchased_at >= ${utc(from)})::float8 AS now,
             sum(i.line_total) FILTER (WHERE inv.purchased_at < ${utc(from)})::float8 AS before
      FROM "JewelleryInvoiceItem" i JOIN "JewelleryInvoice" inv ON inv.id = i.invoice_id
      WHERE ${isSale(branches)} AND inv.purchased_at >= ${utc(before)} AND inv.purchased_at <= ${utc(to)}
      GROUP BY 1, 2
      HAVING sum(i.line_total) FILTER (WHERE inv.purchased_at >= ${utc(from)}) > 0
      ORDER BY 3 DESC, 1, 2 LIMIT 3`;
    const products = await this.prisma.product.findMany({
      where: { id: { in: rows.flatMap((r) => r.product_id ?? []) } },
      select: { id: true, name: true, system_photos: true, images: { select: { image_url: true }, orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }], take: 1 } },
    });
    return rows.map((r) => {
      const product = products.find((p) => p.id === r.product_id);
      return {
        name: product?.name ?? r.item ?? '',
        photo: product?.images[0]?.image_url ?? product?.system_photos[0] ?? null,
        value: money(r.now),
        change: changePct(r.now, r.before ?? 0),
      };
    });
  }

  /** Products with a barcoded piece, and how many of their pieces are not sold */
  private tagged(branches: Branches) {
    return Prisma.sql`tagged AS (
      SELECT p.product_id, count(*) FILTER (WHERE p.current_status <> 'SOLD') AS unsold
      FROM "JewelleryPiece" p JOIN "Product" pr ON pr.id = p.product_id AND NOT pr.is_deleted
      WHERE p.barcode IS NOT NULL ${inBranches('p.current_branch_id', branches)}
      GROUP BY 1
    )`;
  }

  private async stock(branches: Branches) {
    const [row] = await this.prisma.$queryRaw<Array<{ in_stock: number; low: number; out: number }>>`
      WITH ${this.tagged(branches)}
      SELECT (count(*) FILTER (WHERE unsold >= 2))::int AS in_stock, (count(*) FILTER (WHERE unsold = 1))::int AS low, (count(*) FILTER (WHERE unsold = 0))::int AS out
      FROM tagged`;
    return { inStock: row.in_stock, low: row.low, out: row.out };
  }

  private async goldSip(branches: Branches) {
    const found = await this.prisma.scheme.aggregate({
      where: { status: SchemeStatus.ACTIVE, ...(branches && { branch_id: { in: branches } }) },
      _count: { _all: true },
      _sum: { total_amount_paid: true },
    });
    return { active: found._count._all, paid: money(found._sum.total_amount_paid ?? 0) };
  }

  /** What happened in the last 7 days, newest first */
  private async alerts(branches: Branches, all: boolean, now: Date): Promise<DashboardAlert[]> {
    const since = new Date(now.getTime() - ALERT_DAYS * 86_400_000);
    const there = branches && { branch_id: { in: branches } };
    const customer = { select: { full_name: true } };
    const [pieces, customers, bills, sips, waiting, enquiries] = await Promise.all([
      this.prisma.$queryRaw<Array<{ name: string; at: Date }>>`
        WITH ${this.tagged(branches)}
        SELECT pr.name, max(l.created_at) AS at
        FROM tagged t
        JOIN "Product" pr ON pr.id = t.product_id
        JOIN "JewelleryPiece" p ON p.product_id = t.product_id AND p.current_status = 'SOLD' ${inBranches('p.current_branch_id', branches)}
        JOIN "StockLedgerEntry" l ON l.piece_id = p.id AND l.to_status = 'SOLD'
        WHERE t.unsold = 1
        GROUP BY pr.id, pr.name HAVING max(l.created_at) >= ${utc(since)}
        ORDER BY 2 DESC LIMIT ${ALERTS}`,
      this.prisma.customer.findMany({
        where: { AND: [this.customerWhere(branches), { created_at: { gte: since } }] },
        select: { full_name: true, created_at: true }, orderBy: { created_at: 'desc' }, take: ALERTS,
      }),
      this.prisma.invoicePayment.findMany({
        where: {
          ...there, paid_at: { gte: since }, payment_status: PaymentStatus.SUCCESSFUL,
          invoice: { status: { notIn: [InvoiceStatus.CANCELLED, InvoiceStatus.REFUNDED] } },
        },
        select: { amount: true, paid_at: true, customer }, orderBy: { paid_at: 'desc' }, take: ALERTS,
      }),
      all
        ? this.prisma.schemePayment.findMany({
            where: { ...there, paid_at: { gte: since }, payment_status: PaymentStatus.SUCCESSFUL },
            select: { amount: true, paid_at: true, customer }, orderBy: { paid_at: 'desc' }, take: ALERTS,
          })
        : [],
      this.prisma.jewelleryInvoice.findMany({
        where: { ...there, status: InvoiceStatus.PENDING, created_at: { gte: since } },
        select: { total_amount: true, created_at: true, customer }, orderBy: { created_at: 'desc' }, take: ALERTS,
      }),
      all
        ? this.prisma.websiteInquiry.findMany({
            where: { status: WebsiteInquiryStatus.NEW, created_at: { gte: since } },
            select: { name: true, created_at: true }, orderBy: { created_at: 'desc' }, take: ALERTS,
          })
        : [],
    ]);
    const alert = (kind: AlertKind, name: string | null, at: Date, amount?: number): DashboardAlert => ({
      kind, name: name ?? '', at: at.toISOString(), ...(amount !== undefined && { amount: money(amount) }),
    });
    return [
      ...pieces.map((p) => alert('LAST_PIECE', p.name, p.at)),
      ...customers.map((c) => alert('NEW_CUSTOMER', c.full_name, c.created_at)),
      ...bills.map((p) => alert('BILL_PAYMENT', p.customer.full_name, p.paid_at, p.amount)),
      ...sips.map((p) => alert('SIP_PAYMENT', p.customer.full_name, p.paid_at, p.amount)),
      ...waiting.map((b) => alert('BILL_WAITING', b.customer.full_name, b.created_at, b.total_amount)),
      ...enquiries.map((e) => alert('ENQUIRY', e.name, e.created_at)),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, ALERTS);
  }
}
