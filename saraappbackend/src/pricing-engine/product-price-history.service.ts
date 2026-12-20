import { Injectable, NotFoundException } from '@nestjs/common';
import { PieceStatus, Prisma, Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from './pricing-engine.service';

/** Active products that are still available: a product whose pieces are all sold is not. */
export const ON_SALE = {
  status: Status.ACTIVE,
  is_deleted: false,
  OR: [{ jewelleryPieces: { none: {} } }, { jewelleryPieces: { some: { current_status: { not: PieceStatus.SOLD } } } }],
} satisfies Prisma.ProductWhereInput;

/** One writer at a time, so the same price change is never recorded twice. */
const HISTORY_LOCK = 727001;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class ProductPriceHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
  ) {}

  /** Saves the new price of every product on sale whose price changed. Returns how many changed. */
  async record(productIds?: string[]): Promise<number> {
    if (productIds?.length === 0) return 0;
    return this.prisma.$transaction((tx) => this.recordIn(tx, productIds), { maxWait: 15_000, timeout: 60_000 });
  }

  /** The same inside a transaction that also changes a rate: the rate and all prices are saved together or not at all. */
  async recordIn(tx: Prisma.TransactionClient, productIds?: string[]): Promise<number> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${HISTORY_LOCK}::bigint)`;
    const [products, snapshot, config, last] = await Promise.all([
      tx.product.findMany({
        where: { ...ON_SALE, ...(productIds ? { id: { in: productIds } } : {}) },
        select: { id: true, sku: true, category_id: true, components: true },
      }),
      this.pricing.loadRatesSnapshot(tx),
      this.pricing.getBranchBillingConfig(null),
      tx.$queryRaw<Array<{ product_id: string; price: Prisma.Decimal | null }>>`
        SELECT DISTINCT ON ("product_id") "product_id", "price" FROM "ProductPriceHistory" ORDER BY "product_id", "created_at" DESC, "id" DESC`,
    ]);
    const lastPrice = new Map(last.map((r) => [r.product_id, r.price === null ? null : Number(r.price)]));

    const rows: Prisma.ProductPriceHistoryCreateManyInput[] = [];
    for (const product of products) {
      const result = await this.pricing.computeProductBreakupFromData(product, snapshot, config);
      const price = result.price > 0 ? result.price : null;
      // A product that never had a price is not history
      if ((lastPrice.get(product.id) ?? null) === price) continue;
      rows.push({
        product_id: product.id,
        price,
        breakup: price === null ? Prisma.DbNull : ({ ...result.price_breakup } as Prisma.InputJsonObject),
        metal_rate: result.metal_rate ?? null,
      });
    }
    for (let i = 0; i < rows.length; i += 1000) {
      await tx.productPriceHistory.createMany({ data: rows.slice(i, i + 1000) });
    }
    return rows.length;
  }

  /** Price changes of one product, with the lowest and highest price of the last 7 days. */
  async history(productId: string, now = new Date()) {
    const product = await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true, sku: true, name: true } });
    if (!product) throw new NotFoundException('Product not found');
    const since = new Date(now.getTime() - WEEK_MS);
    const [rows, week, before] = await Promise.all([
      this.prisma.productPriceHistory.findMany({ where: { product_id: productId }, orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: 100 }),
      this.prisma.productPriceHistory.findMany({ where: { product_id: productId, created_at: { gt: since } }, select: { price: true } }),
      // The price in force when the week began also counts
      this.prisma.productPriceHistory.findFirst({
        where: { product_id: productId, created_at: { lte: since } },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        select: { price: true },
      }),
    ]);
    const prices = [...week, ...(before ? [before] : [])].flatMap((r) => (r.price === null ? [] : [Number(r.price)]));
    return {
      product,
      last_7_days: prices.length > 0 ? { low: Math.min(...prices), high: Math.max(...prices) } : null,
      changes: rows.map((r) => ({
        price: r.price === null ? null : Number(r.price),
        metal_rate: r.metal_rate === null ? null : Number(r.metal_rate),
        breakup: r.breakup,
        created_at: r.created_at,
      })),
    };
  }
}
