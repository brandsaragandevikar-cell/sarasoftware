import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ComponentType, Prisma } from '@prisma/client';
import { goldPurityFromText } from '../common/utils/rate-rules.util';
import { PrismaService } from '../prisma/prisma.service';
import { productFacts } from '../search/product-facts.util';
import type { EffectiveBillingConfig, ProductComponentLike, RatesSnapshot } from './pricing-engine.types';
import { PricingEngineService } from './pricing-engine.service';
import type { Actor } from './pricing-rules.service';
import { ON_SALE, ProductPriceHistoryService } from './product-price-history.service';

/** A calculated price this far from the sheet's sales amount is marked for checking. */
const CHECK_DIFFERENCE_PERCENT = 20;

const PRODUCT_SELECT = {
  id: true,
  sku: true,
  name: true,
  description: true,
  short_description: true,
  product_type: true,
  gross_weight: true,
  net_weight: true,
  metadata: true,
  category_id: true,
  category: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.ProductSelect;
type SetupProduct = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>;

export interface SetupRow {
  product_id: string;
  sku: string;
  name: string;
  category: string | null;
  status: 'READY' | 'CHECK' | 'MISSING';
  metal: string | null;
  purity: string | null;
  net_weight_gm: number | null;
  diamond_ct: number | null;
  making: string;
  making_source: 'SHEET' | 'RULE' | 'DEFAULT' | null;
  other_charges: number;
  price: number | null;
  sheet_amount: number | null;
  difference: number | null;
  difference_percent: number | null;
  notes: string[];
}

const amount = (meta: Record<string, unknown>, key: string): number | null => {
  const n = Number(String(meta[key] ?? '').replace(/,/g, '').trim() || NaN);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Fills the price details of imported products from the ERP sheet saved with them (Product.metadata).
 * The report changes nothing. Only products without any price details are touched, so nothing typed in the CMS
 * is overwritten, and everything one run adds can be removed again.
 */
@Injectable()
export class PriceSetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    private readonly history: ProductPriceHistoryService,
  ) {}

  async report() {
    const [plans, withDetails, batches] = await Promise.all([
      this.plan(),
      this.prisma.product.count({ where: { ...ON_SALE, components: { some: {} } } }),
      this.prisma.auditLog.findMany({
        where: { record_type: 'PriceSetup' },
        orderBy: { created_at: 'desc' },
        take: 20,
        select: { action: true, record_id: true, created_at: true, new_values: true, user: { select: { name: true } } },
      }),
    ]);
    const rows = plans.map((p) => p.row);
    const count = (status: SetupRow['status']) => rows.filter((r) => r.status === status).length;
    const undone = new Set(batches.filter((b) => b.action === 'PRICE_SETUP_UNDONE').map((b) => b.record_id));
    return {
      summary: { ready: count('READY'), check: count('CHECK'), missing: count('MISSING'), already_set: withDetails },
      rows,
      runs: batches
        .filter((b) => b.action === 'PRICE_SETUP_APPLIED')
        .map((b) => ({
          batch_id: b.record_id,
          created_at: b.created_at,
          by: b.user?.name ?? null,
          products: (b.new_values as { products?: number } | null)?.products ?? 0,
          undone: undone.has(b.record_id),
        })),
    };
  }

  /** Saves the price details of the chosen products. Products with missing facts are refused, never guessed. */
  async apply(productIds: string[], actor: Actor) {
    const plans = await this.plan(productIds);
    const missing = plans.filter((p) => p.row.status === 'MISSING');
    if (missing.length > 0) {
      throw new BadRequestException(`${missing.length} chosen product(s) cannot be priced yet, for example ${missing[0].row.sku}: ${missing[0].row.notes[0]}`);
    }
    if (plans.length === 0) throw new BadRequestException('These products already have price details.');

    const batchId = randomUUID();
    const changed = await this.prisma.$transaction(
      async (tx) => {
        // Locked, so details saved in the CMS at the same moment are not doubled
        const ids = plans.map((p) => p.row.product_id);
        await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" IN (${Prisma.join(ids)}) FOR UPDATE`;
        const taken = await tx.productComponent.findFirst({ where: { product_id: { in: ids } }, select: { product: { select: { sku: true } } } });
        if (taken) throw new BadRequestException(`${taken.product.sku} was given price details meanwhile. Open the report again.`);
        await tx.productComponent.createMany({
          data: plans.flatMap((p) =>
            p.components.map((c) => ({
              ...c,
              component_type: c.component_type as ComponentType,
              product_id: p.row.product_id,
              metadata: { source: 'PRICE_SETUP', batch_id: batchId },
            })),
          ),
        });
        // So an Excel downloaded before this shows that the product was changed since
        await tx.product.updateMany({ where: { id: { in: ids } }, data: { updated_at: new Date() } });
        await this.audit(tx, actor, 'PRICE_SETUP_APPLIED', batchId, { products: plans.length, skus: plans.map((p) => p.row.sku) });
        return this.history.recordIn(tx, ids);
      },
      { maxWait: 15_000, timeout: 120_000 },
    );
    this.pricing.invalidateCache();
    return { batch_id: batchId, products: plans.length, prices_changed: changed };
  }

  /** Removes what one run added. Products edited in the CMS since then keep their new details. */
  async undo(batchId: string, actor: Actor) {
    const ofBatch = { metadata: { path: ['batch_id'], equals: batchId } } satisfies Prisma.ProductComponentWhereInput;
    const removed = await this.prisma.$transaction(
      async (tx) => {
        const components = await tx.productComponent.findMany({ where: ofBatch, select: { product_id: true } });
        if (components.length === 0) throw new NotFoundException('Nothing is left to undo for this run.');
        await tx.productComponent.deleteMany({ where: ofBatch });
        const ids = [...new Set(components.map((c) => c.product_id))];
        // So an Excel downloaded before this shows that the product was changed since
        await tx.product.updateMany({ where: { id: { in: ids } }, data: { updated_at: new Date() } });
        await this.audit(tx, actor, 'PRICE_SETUP_UNDONE', batchId, { products: ids.length });
        await this.history.recordIn(tx, ids);
        return ids.length;
      },
      { maxWait: 15_000, timeout: 120_000 },
    );
    this.pricing.invalidateCache();
    return { batch_id: batchId, products: removed };
  }

  private async plan(productIds?: string[]) {
    const [products, snapshot, config] = await Promise.all([
      this.prisma.product.findMany({
        where: { ...ON_SALE, components: { none: {} }, ...(productIds ? { id: { in: productIds } } : {}) },
        select: PRODUCT_SELECT,
        orderBy: { sku: 'asc' },
      }),
      this.pricing.getRatesSnapshot(true),
      this.pricing.getBranchBillingConfig(null),
    ]);
    return Promise.all(products.map((p) => this.planProduct(p, snapshot, config)));
  }

  private async planProduct(product: SetupProduct, snapshot: RatesSnapshot, config: EffectiveBillingConfig) {
    const meta = (product.metadata && typeof product.metadata === 'object' ? product.metadata : {}) as Record<string, unknown>;
    const facts = productFacts(product);
    const metal = facts.primary_metal;
    const { purity, net_weight: net, diamond_weight_ct: diamond } = facts;
    const missing: string[] = [];
    const check: string[] = [];

    if (!metal) missing.push('The metal was not found.');
    if (!purity) missing.push('The purity was not found.');
    if (!net) missing.push('The net weight is missing or 0.');
    if (metal === 'GOLD' && purity && !goldPurityFromText({ name: product.name, metadata: meta }) && !meta['Purity']) {
      check.push(`The purity ${purity} is written only in the description.`);
    }
    const gross = amount(meta, 'Gross Wt') ?? product.gross_weight;
    if (gross && net && net > gross) check.push(`The net weight ${net} g is above the gross weight ${gross} g.`);

    const components: ProductComponentLike[] = [];
    if (metal && purity && net) {
      const base = { material: metal, purity, weight: net, weight_unit: 'GM' };
      components.push({ component_type: 'METAL', ...base, rate_source: `${metal}_${purity}` });
      if (diamond) components.push({ component_type: 'DIAMOND', material: 'DIAMOND', weight: diamond, weight_unit: 'CT', rate_source: 'DIAMOND' });
      const labour = amount(meta, 'Labour Amt');
      const labourRate = amount(meta, 'Labour Rate');
      if (labour) {
        // Per gram only when the sheet's own numbers agree, so the saved charge always gives the sheet's amount
        const perGram = labourRate !== null && Math.abs(labourRate * net - labour) <= labour * 0.01;
        components.push({ component_type: 'MAKING', ...base, ...(perGram ? { per_gram_charge: labourRate } : { fixed_charge: labour }) });
      } else if (labourRate) {
        check.push(`The sheet has a labour rate (${labourRate}) but no labour amount, so the rule is used.`);
      }
    }
    const other = amount(meta, 'Oth. Amt') ?? 0;
    if (other > 0 && components.length > 0) components.push({ component_type: 'OTHER', fixed_charge: other });

    const result =
      missing.length === 0
        ? await this.pricing.computeProductBreakupFromData({ id: product.id, sku: product.sku, category_id: product.category_id, components }, snapshot, config)
        : null;
    if (result?.rate_missing) missing.push(result.rate_missing);
    const price = result && !result.rate_missing && result.price > 0 ? result.price : null;

    const sheet = amount(meta, 'To Day Tot. Sales Amt');
    const difference = price !== null && sheet !== null ? Math.round(price - sheet) : null;
    const percent = difference !== null && sheet ? Number(((difference / sheet) * 100).toFixed(1)) : null;
    if (percent !== null && Math.abs(percent) > CHECK_DIFFERENCE_PERCENT) check.push(`The price differs ${percent}% from the sheet.`);
    if (price !== null && result!.price_breakup.making > result!.price_breakup.gold) check.push('The making charge is higher than the metal value.');

    const own = components.find((c) => c.component_type === 'MAKING');
    const row: SetupRow = {
      product_id: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category?.name ?? null,
      status: missing.length > 0 ? 'MISSING' : check.length > 0 ? 'CHECK' : 'READY',
      metal,
      purity,
      net_weight_gm: net,
      diamond_ct: diamond,
      making: own?.per_gram_charge
        ? `Rs ${own.per_gram_charge} per gram`
        : own?.fixed_charge
          ? `Rs ${own.fixed_charge}`
          : result
            ? `Rs ${result.price_breakup.making}`
            : '',
      making_source: own ? 'SHEET' : result?.making_source === 'RULE' ? 'RULE' : result ? 'DEFAULT' : null,
      other_charges: other,
      price,
      sheet_amount: sheet,
      difference,
      difference_percent: percent,
      notes: [...missing, ...check],
    };
    return { row, components };
  }

  private audit(tx: Prisma.TransactionClient, actor: Actor, action: string, batchId: string, values: Prisma.InputJsonObject) {
    return tx.auditLog.create({ data: { user_id: actor.userId, action, record_type: 'PriceSetup', record_id: batchId, new_values: values } });
  }
}
