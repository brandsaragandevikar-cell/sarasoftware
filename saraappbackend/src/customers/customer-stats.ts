import { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { CUSTOMER_STATS, type CustomerStat } from './customer-table';

export interface StatsAsk {
  /** Only these customers (the ones the other filters found); null means all customers */
  ids: string[] | null;
  sort?: { id: CustomerStat; desc: boolean } | null;
  numbers: Partial<Record<CustomerStat, { min?: number; max?: number }>>;
  top: Array<{ id: CustomerStat; direction: 'highest' | 'lowest'; count: number }>;
}

/**
 * Bills and Gold SIP added up for each customer, in the database.
 * Cancelled bills are left out, as in the list of customers.
 * The column names come only from CUSTOMER_STATS, never from the request.
 */
function perCustomer(ids: string[] | null) {
  const onlyThese = (column: string) => (ids ? Prisma.sql`AND ${Prisma.raw(column)} = ANY(${ids}::text[])` : Prisma.empty);
  return Prisma.sql`
    inv AS (
      SELECT customer_id, count(*)::float8 AS bills, coalesce(sum(total_amount), 0)::float8 AS spent, coalesce(sum(total_gold_weight_gm), 0)::float8 AS gold
      FROM "JewelleryInvoice" WHERE status <> 'CANCELLED' ${onlyThese('customer_id')} GROUP BY customer_id
    ),
    sch AS (
      SELECT customer_id, count(*)::float8 AS schemes, coalesce(sum(total_amount_paid), 0)::float8 AS scheme_paid
      FROM "Scheme" WHERE true ${onlyThese('customer_id')} GROUP BY customer_id
    ),
    everyone AS (
      SELECT c.id, coalesce(inv.bills, 0) AS bills, coalesce(inv.spent, 0) AS spent, coalesce(inv.gold, 0) AS gold,
             coalesce(sch.schemes, 0) AS schemes, coalesce(sch.scheme_paid, 0) AS scheme_paid
      FROM "Customer" c LEFT JOIN inv ON inv.customer_id = c.id LEFT JOIN sch ON sch.customer_id = c.id
      ${ids ? Prisma.sql`WHERE c.id = ANY(${ids}::text[])` : Prisma.empty}
    )`;
}

function limited(ask: StatsAsk) {
  const conditions: Prisma.Sql[] = [];
  for (const id of CUSTOMER_STATS) {
    const range = ask.numbers[id];
    if (range?.min !== undefined) conditions.push(Prisma.sql`${Prisma.raw(id)} >= ${range.min}`);
    if (range?.max !== undefined) conditions.push(Prisma.sql`${Prisma.raw(id)} <= ${range.max}`);
  }
  for (const t of ask.top) {
    conditions.push(
      Prisma.sql`id IN (SELECT id FROM everyone ORDER BY ${Prisma.raw(t.id)} ${Prisma.raw(t.direction === 'highest' ? 'DESC' : 'ASC')}, id LIMIT ${t.count})`,
    );
  }
  return conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;
}

/** One page of customer ids in the order asked, and how many customers there are in all */
export async function statsPage(prisma: PrismaService, ask: StatsAsk, limit: number, offset: number): Promise<{ ids: string[]; total: number }> {
  const order = ask.sort ? Prisma.sql`${Prisma.raw(ask.sort.id)} ${Prisma.raw(ask.sort.desc ? 'DESC' : 'ASC')}, id` : Prisma.sql`id`;
  const rows = await prisma.$queryRaw<Array<{ id: string; total: bigint }>>(Prisma.sql`
    WITH ${perCustomer(ask.ids)}, found AS (SELECT * FROM everyone ${limited(ask)})
    SELECT id, (SELECT count(*) FROM found) AS total FROM found ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`);
  if (rows.length > 0) return { ids: rows.map((r) => r.id), total: Number(rows[0].total) };
  // An empty page: the total still has to be right (a page far beyond the end)
  const [{ total }] = await prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`
    WITH ${perCustomer(ask.ids)}, found AS (SELECT * FROM everyone ${limited(ask)}) SELECT count(*) AS total FROM found`);
  return { ids: [], total: Number(total) };
}

/** How many customers there are and what their columns add up to */
export async function statsTotals(prisma: PrismaService, ask: StatsAsk): Promise<{ count: number; sums: Record<CustomerStat, number> }> {
  const [row] = await prisma.$queryRaw<Array<Record<string, number | bigint>>>(Prisma.sql`
    WITH ${perCustomer(ask.ids)}, found AS (SELECT * FROM everyone ${limited(ask)})
    SELECT count(*) AS count, coalesce(sum(bills), 0)::float8 AS bills, coalesce(sum(spent), 0)::float8 AS spent, coalesce(sum(gold), 0)::float8 AS gold,
           coalesce(sum(schemes), 0)::float8 AS schemes, coalesce(sum(scheme_paid), 0)::float8 AS scheme_paid FROM found`);
  const round = (n: number | bigint) => Math.round(Number(n) * 1000) / 1000;
  return {
    count: Number(row.count),
    sums: { bills: round(row.bills), spent: round(row.spent), gold: round(row.gold), schemes: round(row.schemes), scheme_paid: round(row.scheme_paid) },
  };
}

/** The numbers of the cards above the table: customers, those with more than one branch, from the app, and what they spent */
export async function customerSummary(prisma: PrismaService, ids: string[] | null) {
  const only = (column: string) => (ids ? Prisma.sql`AND ${Prisma.raw(column)} = ANY(${ids}::text[])` : Prisma.empty);
  const [row] = await prisma.$queryRaw<Array<{ customers: bigint; self_app: bigint; spent: number; multi_branch: bigint }>>(Prisma.sql`
    SELECT
      (SELECT count(*) FROM "Customer" WHERE true ${only('id')}) AS customers,
      (SELECT count(*) FROM "Customer" WHERE registration_source = 'SELF_APP' ${only('id')}) AS self_app,
      (SELECT coalesce(sum(total_amount), 0)::float8 FROM "JewelleryInvoice" WHERE status <> 'CANCELLED' ${only('customer_id')}) AS spent,
      (SELECT count(*) FROM (
        SELECT customer_id FROM (
          SELECT id AS customer_id, preferred_branch_id AS branch_id FROM "Customer" WHERE preferred_branch_id IS NOT NULL ${only('id')}
          UNION SELECT customer_id, branch_id FROM "JewelleryInvoice" WHERE status <> 'CANCELLED' ${only('customer_id')}
          UNION SELECT customer_id, branch_id FROM "Scheme" WHERE true ${only('customer_id')}
        ) u GROUP BY customer_id HAVING count(*) > 1
      ) m) AS multi_branch`);
  return { customers: Number(row.customers), selfApp: Number(row.self_app), spent: Math.round(row.spent * 100) / 100, multiBranch: Number(row.multi_branch) };
}
