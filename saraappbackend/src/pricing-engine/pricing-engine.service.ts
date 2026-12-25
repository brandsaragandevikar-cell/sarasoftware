import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, Role, RoundingMode, Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { applyInvoiceRounding } from '../common/utils/document-series.util';
import { normalizeRatePerBaseUnit } from '../common/utils/metal-rate.util';
import { setPriceFirstMessage } from '../common/utils/rate-rules.util';
import { applyPriceHold, type SavedBillItem } from './price-hold.util';
import { FIXED_PRICE_MISSING, FIXED_PURITY, fixedLineOf, fixedPriceOf, splitFixedPrice } from './fixed-price.util';
import { ENGINE_VERSION, calculatePrice, type MakingCharge } from './price-kernel';
import { discountFromRule, makingFromRule, matchingRules, type ActivePricingRule } from './pricing-rules.util';
import type {
  ActiveRateRecord,
  BatchLinePricingResult,
  ChargeSource,
  EffectiveBillingConfig,
  LinePricingComputed,
  LinePricingInput,
  PieceChargeDefaults,
  ProductComponentLike,
  ProductLikeForPricing,
  ProductPriceBreakup,
  RatesSnapshot,
} from './pricing-engine.types';

const CACHE_TTL_MS = 60_000;
/** Rate used for diamonds saved without a quality */
export const STANDARD_DIAMOND = 'STANDARD';
const STANDARD_24K_FINENESS = 99.9;

const DEFAULT_BILLING_CONFIG: EffectiveBillingConfig = {
  branch_id: null,
  default_gst_rate: 3,
  rounding_mode: RoundingMode.NEAREST_RUPEE,
  default_making_charge_pct: 12,
  cashier_max_discount_pct: 5,
  allow_manual_rate_override: true,
  require_customer_phone: true,
  require_supervisor_for_reversal: true,
  reversal_window_days: 30,
  whatsapp_enabled: true,
};

/** Only these roles may type a rate or charge that differs from the calculated one. */
const RATE_OVERRIDE_PRIVILEGED_ROLES = new Set<string>([
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.MANAGER,
  Role.SUPERVISOR,
]);

@Injectable()
export class PricingEngineService {
  private readonly logger = new Logger(PricingEngineService.name);
  private ratesSnapshotCache: RatesSnapshot | null = null;
  private cacheVersion = 0;
  private billingConfigCache = new Map<string, { config: EffectiveBillingConfig; fetchedAt: number }>();
  private productPriceCache = new Map<string, ProductPriceBreakup>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Clears cached rates, billing config, and computed product prices after any master/rate update.
   */
  invalidateCache(): void {
    this.cacheVersion++;
    this.ratesSnapshotCache = null;
    this.billingConfigCache.clear();
    this.productPriceCache.clear();
  }

  /**
   * Normalizes a MetalRate value into its per-base-unit (per gram for metals, per carat for diamonds).
   */
  normalizeRatePerBaseUnit(
    material: string,
    rate: number,
    unit?: string | null,
  ): { ratePerBaseUnit: number; baseUnit: 'GM' | 'CT' } {
    return normalizeRatePerBaseUnit(material, rate, unit);
  }

  /**
   * Normalizes component weight into the base rate unit (grams or carats).
   */
  normalizeWeightToBaseUnit(
    weight: number,
    weightUnit: string | null | undefined,
    targetUnit: 'GM' | 'CT',
  ): number {
    const unitUpper = (weightUnit || '').trim().toUpperCase();
    if (targetUnit === 'CT') {
      if (unitUpper === 'MG') return weight / 200;
      return weight;
    }
    if (unitUpper === 'MG') return weight / 1000;
    if (unitUpper === 'KG') return weight * 1000;
    return weight;
  }

  /**
   * Resolves effective BillingConfig for a branch, falling back to global default policy.
   */
  async getBranchBillingConfig(branchId?: string | null): Promise<EffectiveBillingConfig> {
    const cacheKey = branchId || '__GLOBAL__';
    const cached = this.billingConfigCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.config;
    }

    const billingConfigDelegate = (this.prisma as unknown as {
      billingConfig?: { findFirst?: (args: unknown) => Promise<Partial<EffectiveBillingConfig> | null> };
    }).billingConfig;

    if (!billingConfigDelegate || typeof billingConfigDelegate.findFirst !== 'function') {
      return { ...DEFAULT_BILLING_CONFIG };
    }

    const specific = branchId
      ? await billingConfigDelegate.findFirst({ where: { branch_id: branchId } })
      : null;
    const globalCfg =
      specific ?? (await billingConfigDelegate.findFirst({ where: { branch_id: null } }));

    // branch_id stays the branch that was asked for, so branch rules work without branch billing settings
    const resolved: EffectiveBillingConfig = globalCfg
      ? {
          branch_id: branchId ?? null,
          default_gst_rate: globalCfg.default_gst_rate ?? DEFAULT_BILLING_CONFIG.default_gst_rate,
          rounding_mode: globalCfg.rounding_mode ?? DEFAULT_BILLING_CONFIG.rounding_mode,
          default_making_charge_pct:
            globalCfg.default_making_charge_pct ?? DEFAULT_BILLING_CONFIG.default_making_charge_pct,
          cashier_max_discount_pct:
            globalCfg.cashier_max_discount_pct ?? DEFAULT_BILLING_CONFIG.cashier_max_discount_pct,
          allow_manual_rate_override:
            globalCfg.allow_manual_rate_override ??
            DEFAULT_BILLING_CONFIG.allow_manual_rate_override,
          require_customer_phone:
            globalCfg.require_customer_phone ?? DEFAULT_BILLING_CONFIG.require_customer_phone,
          require_supervisor_for_reversal:
            globalCfg.require_supervisor_for_reversal ??
            DEFAULT_BILLING_CONFIG.require_supervisor_for_reversal,
          reversal_window_days:
            globalCfg.reversal_window_days ?? DEFAULT_BILLING_CONFIG.reversal_window_days,
          whatsapp_enabled: globalCfg.whatsapp_enabled ?? DEFAULT_BILLING_CONFIG.whatsapp_enabled,
        }
      : { ...DEFAULT_BILLING_CONFIG, branch_id: branchId ?? null };

    this.billingConfigCache.set(cacheKey, { config: resolved, fetchedAt: Date.now() });
    return resolved;
  }

  /**
   * Loads active MetalRate and PurityMaster snapshot with short-lived in-memory caching.
   */
  async getRatesSnapshot(forceRefresh = false): Promise<RatesSnapshot> {
    if (
      !forceRefresh &&
      this.ratesSnapshotCache &&
      Date.now() - this.ratesSnapshotCache.fetchedAt < CACHE_TTL_MS
    ) {
      return this.ratesSnapshotCache;
    }
    const startedAt = this.cacheVersion;
    const snapshot = await this.loadRatesSnapshot();
    // A rate saved while this was loading must not be hidden behind the older values
    if (startedAt === this.cacheVersion && typeof this.prisma.metalRate?.findMany === 'function') {
      this.ratesSnapshotCache = snapshot;
    }
    return snapshot;
  }

  /** Reads rates and rules from the database, or from inside a transaction before it is committed. */
  async loadRatesSnapshot(db: Prisma.TransactionClient = this.prisma): Promise<RatesSnapshot> {
    const metalRateDelegate = (db as unknown as {
      metalRate?: {
        findMany?: (args: unknown) => Promise<
          Array<{
            id: string;
            material: string;
            purity: string;
            rate: number;
            unit: string;
            currency?: string;
            effective_from: Date;
          }>
        >;
      };
    }).metalRate;

    const purityMasterDelegate = (db as unknown as {
      purityMaster?: {
        findMany?: (args: unknown) => Promise<
          Array<{ material: string; purity: string; fineness_pct: number }>
        >;
      };
    }).purityMaster;

    const now = new Date();
    const [rawRates, rawPurities, rawRules, categories] = await Promise.all([
      metalRateDelegate && typeof metalRateDelegate.findMany === 'function'
        ? metalRateDelegate.findMany({
            where: { is_active: true },
            orderBy: { effective_from: 'desc' },
          })
        : Promise.resolve([]),
      purityMasterDelegate && typeof purityMasterDelegate.findMany === 'function'
        ? purityMasterDelegate.findMany({
            where: { status: Status.ACTIVE },
          })
        : Promise.resolve([]),
      // Scheduled rules are loaded too: each price calculation checks the start and end time itself
      db.pricingRule?.findMany({
        where: { status: 'APPROVED', OR: [{ ends_at: null }, { ends_at: { gt: now } }] },
      }) ?? [],
      db.category?.findMany?.({ select: { id: true, parent_id: true } }) ?? [],
    ]);

    const rates: ActiveRateRecord[] = rawRates.map((r) => {
      const normalized = this.normalizeRatePerBaseUnit(r.material, r.rate, r.unit);
      return {
        id: r.id,
        material: (r.material || '').trim().toUpperCase(),
        purity: (r.purity || '').trim().toUpperCase(),
        rate: r.rate,
        unit: (r.unit || '').trim().toUpperCase(),
        ratePerBaseUnit: normalized.ratePerBaseUnit,
        baseUnit: normalized.baseUnit,
        currency: r.currency || 'INR',
        effective_from: r.effective_from,
      };
    });

    const finenessByKey = new Map<string, number>();
    for (const p of rawPurities) {
      finenessByKey.set(
        `${p.material.trim().toUpperCase()}::${p.purity.trim().toUpperCase()}`,
        p.fineness_pct,
      );
    }

    const snapshot: RatesSnapshot = {
      rates,
      finenessByKey,
      rules: (rawRules ?? []).map((r) => ({ ...r, value: Number(r.value) })),
      categoryParents: new Map((categories ?? []).map((c) => [c.id, c.parent_id])),
      fetchedAt: Date.now(),
    };

    return snapshot;
  }

  private parseMaterialAndPurity(
    material?: string | null,
    purity?: string | null,
    rateSource?: string | null,
  ): { material: string; purity: string } {
    let resolvedMaterial = (material || '').trim().toUpperCase();
    let resolvedPurity = (purity || '').trim().toUpperCase();

    if ((!resolvedMaterial || !resolvedPurity) && rateSource) {
      const parts = rateSource.trim().toUpperCase().split(/[_\s-]+/).filter(Boolean);
      if (!resolvedMaterial && parts[0]) {
        resolvedMaterial = parts[0];
      }
      if (!resolvedPurity && parts.length > 1) {
        resolvedPurity = parts.slice(1).join('-');
      }
    }

    return { material: resolvedMaterial, purity: resolvedPurity };
  }

  /**
   * Resolves a normalized per-unit rate from an in-memory snapshot, with optional PurityMaster fineness
   * derivation from 24K gold. Returns null when there is no rate: a price is never guessed.
   */
  resolveRateFromSnapshot(
    snapshot: RatesSnapshot,
    material: string,
    purity?: string | null,
  ): ActiveRateRecord | null {
    const mat = material.trim().toUpperCase();
    const pur = (purity || '').trim().toUpperCase();

    if (pur) {
      const exact = snapshot.rates.find((r) => r.material === mat && r.purity === pur);
      if (exact) return exact;
    }

    if (mat === 'DIAMOND') {
      // A quality without its own rate has no price; only diamonds saved without a quality use the standard rate
      if (pur) return null;
      const diamonds = snapshot.rates.filter((r) => r.material === 'DIAMOND');
      return diamonds.find((r) => r.purity === STANDARD_DIAMOND) ?? (diamonds.length === 1 ? diamonds[0] : null);
    }

    if (mat === 'GOLD' && pur) {
      const base24k = snapshot.rates.find((r) => r.material === 'GOLD' && r.purity === '24K');
      const requestedFineness = snapshot.finenessByKey.get(`GOLD::${pur}`);
      const base24kFineness = snapshot.finenessByKey.get('GOLD::24K') ?? STANDARD_24K_FINENESS;
      if (base24k && requestedFineness && base24kFineness > 0) {
        const derivedRate = Number(
          ((base24k.ratePerBaseUnit * requestedFineness) / base24kFineness).toFixed(2),
        );
        return {
          ...base24k,
          purity: pur,
          rate: derivedRate,
          ratePerBaseUnit: derivedRate,
          baseUnit: 'GM',
        };
      }
    }

    return null;
  }

  /** "Set the price first" text when this metal's Live Rate is 0 (not in use), else null. */
  private rateMissingMessage(snapshot: RatesSnapshot, material: string, purity?: string | null): string | null {
    if (!material || (!purity && material !== 'DIAMOND')) return null;
    const rate = this.resolveRateFromSnapshot(snapshot, material, purity);
    return rate && rate.ratePerBaseUnit <= 0 ? setPriceFirstMessage(material, purity || STANDARD_DIAMOND) : null;
  }

  /** Stops the work in hand when any of these metals has a Live Rate of 0. */
  async assertRatesSet(
    items: Array<{ material?: string | null; purity?: string | null; rate_source?: string | null }>,
  ): Promise<void> {
    if (items.length === 0) return;
    const snapshot = await this.getRatesSnapshot();
    for (const item of items) {
      const { material, purity } = this.parseMaterialAndPurity(item.material, item.purity, item.rate_source);
      const message = this.rateMissingMessage(snapshot, material, purity);
      if (message) throw new BadRequestException(message);
    }
  }

  /**
   * Looks up the live per-gram (or per-carat for DIAMOND) rate for a given material and purity.
   */
  async lookupRatePerGram(
    material: string,
    purity: string,
  ): Promise<number> {
    const mat = (material || 'GOLD').trim().toUpperCase();
    const pur = (purity || '22K').trim().toUpperCase();

    const metalRateDelegate = (this.prisma as unknown as {
      metalRate?: {
        findMany?: (args: unknown) => Promise<unknown[]>;
        findFirst?: (args: unknown) => Promise<{ rate: number; unit?: string | null } | null>;
      };
    }).metalRate;

    if (metalRateDelegate && typeof metalRateDelegate.findMany === 'function') {
      const snapshot = await this.getRatesSnapshot();
      const matched = this.resolveRateFromSnapshot(snapshot, mat, pur);
      if (matched) return matched.ratePerBaseUnit;
    }

    // Fallback path for unit tests that mock only metalRate.findFirst
    if (metalRateDelegate && typeof metalRateDelegate.findFirst === 'function') {
      const direct = await metalRateDelegate.findFirst({
        where:
          mat === 'DIAMOND'
            ? { material: 'DIAMOND', is_active: true }
            : {
                material: { equals: mat, mode: 'insensitive' },
                purity: { equals: pur, mode: 'insensitive' },
                is_active: true,
              },
        orderBy: { effective_from: 'desc' },
      });
      if (direct) {
        return this.normalizeRatePerBaseUnit(mat, direct.rate, direct.unit).ratePerBaseUnit;
      }
    }

    return 0;
  }

  private async resolveComponentRate(
    snapshot: RatesSnapshot,
    material: string,
    purity?: string | null,
  ): Promise<ActiveRateRecord | null> {
    const fromSnapshot = this.resolveRateFromSnapshot(snapshot, material, purity);
    if (fromSnapshot) return fromSnapshot;

    // Fallback for test environments mocking only metalRate.findFirst
    const metalRateDelegate = (this.prisma as unknown as {
      metalRate?: {
        findFirst?: (args: unknown) => Promise<{
          id?: string;
          material?: string;
          purity?: string;
          rate: number;
          unit?: string | null;
          effective_from?: Date;
        } | null>;
      };
    }).metalRate;

    const hasSnapshot = typeof (this.prisma.metalRate as { findMany?: unknown })?.findMany === 'function';
    if (hasSnapshot || !metalRateDelegate || typeof metalRateDelegate.findFirst !== 'function') {
      return null;
    }

    const row = await metalRateDelegate.findFirst({
      where:
        material === 'DIAMOND'
          ? { material: 'DIAMOND', is_active: true }
          : {
              material,
              ...(purity ? { purity } : {}),
              is_active: true,
            },
      orderBy: { effective_from: 'desc' },
    });

    if (!row) return null;

    const normalized = this.normalizeRatePerBaseUnit(material, row.rate, row.unit);
    return {
      id: row.id || `${material}-${purity || 'ANY'}`,
      material,
      purity: (purity || row.purity || '').toUpperCase(),
      rate: row.rate,
      unit: (row.unit || normalized.baseUnit).toUpperCase(),
      ratePerBaseUnit: normalized.ratePerBaseUnit,
      baseUnit: normalized.baseUnit,
      currency: 'INR',
      effective_from: row.effective_from || new Date(),
    };
  }

  /**
   * Computes a ProductPriceBreakup from an in-memory product + snapshot + billing config.
   */
  async computeProductBreakupFromData(
    product: ProductLikeForPricing,
    snapshot: RatesSnapshot,
    billingConfig: EffectiveBillingConfig,
  ): Promise<ProductPriceBreakup> {
    const components = product.components ?? [];
    const fixedLine = fixedLineOf(components);
    if (fixedLine) return this.fixedPriceBreakup(product, fixedLine, snapshot, billingConfig);
    const metals: Array<{ weight: number; rate: number }> = [];
    const diamonds: Array<{ carats: number; rate: number }> = [];
    let stone = 0;
    let other = 0;
    let productMaking: MakingCharge | null = null;
    let mainMetal: { material: string; purity: string } | null = null;
    let missing: string | null = null;

    const metalRowCount = components.filter((c) => (c.component_type || '').trim().toUpperCase() === 'METAL').length;
    // Labour typed on the product: % of each metal row's value, plus the typed amount of diamond, stone and other rows
    let productLabour = new Prisma.Decimal(0);
    // A row's labour is a % of its own amount, or a typed Rs amount. Rows saved before labour_type existed keep their old rule.
    const labourIsPercent = (comp: ProductComponentLike, metalRow: boolean) =>
      (comp.labour_type ?? (metalRow ? 'PERCENT' : 'FIXED')) === 'PERCENT';
    const percentOf = (amount: Prisma.Decimal, comp: ProductComponentLike) =>
      amount.times(comp.percentage_charge || 0).div(100);
    for (const comp of components) {
      const compType = (comp.component_type || '').trim().toUpperCase();
      if (compType === 'METAL' || compType === 'DIAMOND') {
        const isDiamond = compType === 'DIAMOND';
        const percentMode = labourIsPercent(comp, !isDiamond);
        const parsed = this.parseMaterialAndPurity(comp.material || (isDiamond ? 'DIAMOND' : null), comp.purity, comp.rate_source);
        if (!isDiamond) mainMetal ??= parsed;
        // A blank metal weight takes the product's Net Weight, when that is the only metal row
        const useNetWeight = !isDiamond && !comp.weight && metalRowCount === 1 && !!product.net_weight;
        const weightValue = comp.weight || (useNetWeight ? product.net_weight : undefined);
        const weightUnit = useNetWeight ? 'GM' : comp.weight_unit;
        if (!percentMode) productLabour = productLabour.plus(comp.labour_amount || 0);
        if (!weightValue) {
          if (!isDiamond) missing ??= 'The net weight is not set, so there is no price.';
          continue;
        }
        if (!isDiamond && (!parsed.material || !parsed.purity)) {
          missing ??= 'The metal or purity is not set, so there is no price.';
          continue;
        }
        const material = isDiamond ? 'DIAMOND' : parsed.material;
        const rate = await this.resolveComponentRate(snapshot, material, parsed.purity || undefined);
        if (!rate || rate.ratePerBaseUnit <= 0) {
          missing ??= setPriceFirstMessage(material, parsed.purity || STANDARD_DIAMOND);
          continue;
        }
        const weight = this.normalizeWeightToBaseUnit(weightValue, weightUnit, rate.baseUnit);
        const rowValue = new Prisma.Decimal(weight).times(rate.ratePerBaseUnit);
        if (percentMode) productLabour = productLabour.plus(percentOf(rowValue, comp));
        if (isDiamond) {
          diamonds.push({ carats: weight, rate: rate.ratePerBaseUnit });
        } else {
          metals.push({ weight, rate: rate.ratePerBaseUnit });
        }
      } else if (compType === 'STONE') {
        stone += comp.fixed_charge || 0;
        productLabour = labourIsPercent(comp, false)
          ? productLabour.plus(percentOf(new Prisma.Decimal(comp.fixed_charge || 0), comp))
          : productLabour.plus(comp.labour_amount || 0);
      } else if (compType === 'OTHER') {
        other += comp.fixed_charge || 0;
        productLabour = labourIsPercent(comp, false)
          ? productLabour.plus(percentOf(new Prisma.Decimal(comp.fixed_charge || 0), comp))
          : productLabour.plus(comp.labour_amount || 0);
      } else if (compType === 'MAKING' || compType === 'MAKING_CHARGE') {
        productMaking = addMaking(productMaking, comp);
      }
    }

    const scope = { product_id: product.id, category_id: product.category_id, ...mainMetal, branch_id: billingConfig.branch_id };
    // Labour typed on the product replaces the category's making rule
    const hasProductLabour = productLabour.gt(0) || productMaking !== null;
    const making = hasProductLabour
      ? {
          charge: {
            percent: productMaking?.percent ?? 0,
            per_gram: productMaking?.per_gram ?? 0,
            fixed: (productMaking?.fixed ?? 0) + productLabour.toNumber(),
          },
          source: 'PRODUCT' as ChargeSource,
          rule_id: null,
        }
      : metals.length > 0
        ? this.makingFor(snapshot, scope, billingConfig)
        : { charge: {}, source: 'NONE' as ChargeSource, rule_id: null };
    const gst = this.gstFor(snapshot, scope, billingConfig);

    // Charges alone would be a wrong, very low price: no price at all until every part can be priced
    const price = calculatePrice(
      missing
        ? { metals: [], gst_rate: gst.rate }
        : {
            metals,
            diamonds,
            making: making.charge,
            stone,
            other,
            discounts: matchingRules(snapshot.rules, 'DISCOUNT', scope, snapshot.categoryParents).map(discountFromRule),
            gst_rate: gst.rate,
          },
    );
    const { roundedTotal, roundingAmount } = applyInvoiceRounding(price.total, billingConfig.rounding_mode);

    return {
      sku: product.sku,
      price: roundedTotal,
      gst_rate: gst.rate,
      rounding_mode: billingConfig.rounding_mode,
      rounding_amount: roundingAmount,
      price_breakup: {
        gold: price.metal,
        diamond: price.diamond,
        making: price.making,
        stone: price.stone,
        other: price.other,
        subtotal: price.subtotal,
        discount: price.discount,
        gst_rate: gst.rate,
        gst: price.gst,
        rounding: roundingAmount,
        total: roundedTotal,
      },
      metal_rate: metals[0]?.rate ?? null,
      ...(missing
        ? { rate_missing: missing }
        : { making_source: making.source, making_rule_id: making.rule_id, discount_rule_id: price.discount_rule_id }),
    };
  }

  /**
   * A Fixed product costs the price typed on its metal line, GST included: the price without GST and the GST are
   * worked out of it with the GST % of today, so a change of GST changes only the split. No Live Rate, labour,
   * sub-item amounts, discount rules or invoice rounding.
   */
  private fixedPriceBreakup(
    product: ProductLikeForPricing,
    line: ProductComponentLike,
    snapshot: RatesSnapshot,
    config: EffectiveBillingConfig,
  ): ProductPriceBreakup {
    const material = (line.material || '').trim().toUpperCase() || null;
    const gst = this.gstFor(snapshot, { product_id: product.id, category_id: product.category_id, material, purity: FIXED_PURITY, branch_id: config.branch_id }, config);
    const { subtotal, gst: gstAmount, total } = splitFixedPrice(fixedPriceOf([line]) ?? 0, gst.rate);
    return {
      sku: product.sku,
      price: total,
      gst_rate: gst.rate,
      rounding_mode: config.rounding_mode,
      rounding_amount: 0,
      price_breakup: { gold: subtotal, diamond: 0, making: 0, stone: 0, other: 0, subtotal, discount: 0, gst_rate: gst.rate, gst: gstAmount, rounding: 0, total },
      metal_rate: null,
      fixed_price: true,
      ...(total > 0 ? { making_source: 'NONE' as ChargeSource, making_rule_id: null, discount_rule_id: null } : { rate_missing: FIXED_PRICE_MISSING }),
    };
  }

  /** Making charge for an item without its own: the most specific rule, else the default in Billing Settings. */
  private makingFor(
    snapshot: RatesSnapshot,
    scope: Parameters<typeof matchingRules>[2],
    config: EffectiveBillingConfig,
  ): { charge: MakingCharge; source: ChargeSource; rule_id: string | null } {
    const rule: ActivePricingRule | undefined = matchingRules(snapshot.rules, 'MAKING', scope, snapshot.categoryParents)[0];
    if (rule) return { charge: makingFromRule(rule), source: 'RULE', rule_id: rule.id };
    return { charge: { percent: config.default_making_charge_pct || 0 }, source: 'DEFAULT', rule_id: null };
  }

  private gstFor(snapshot: RatesSnapshot, scope: Parameters<typeof matchingRules>[2], config: EffectiveBillingConfig) {
    const rule: ActivePricingRule | undefined = matchingRules(snapshot.rules, 'GST', scope, snapshot.categoryParents)[0];
    return { rate: rule ? rule.value : (config.default_gst_rate ?? 3), rule_id: rule?.id ?? null };
  }

  /**
   * Calculates live price breakup for a given catalog product ID.
   */
  async calculatePriceBreakup(
    productId: string,
    options?: { branchId?: string | null },
  ): Promise<ProductPriceBreakup> {
    const cacheKey = `${productId}::${options?.branchId || 'GLOBAL'}`;
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      include: { components: true },
    });

    if (!product) {
      throw new Error('Product not found');
    }

    const [snapshot, billingConfig] = await Promise.all([
      this.getRatesSnapshot(),
      this.getBranchBillingConfig(options?.branchId),
    ]);

    const result = await this.computeProductBreakupFromData(product, snapshot, billingConfig);
    this.productPriceCache.set(cacheKey, result);
    return result;
  }

  /**
   * Previews live price breakup for unsaved ProductForm component arrays.
   */
  async previewProductComponents(input: {
    sku?: string;
    product_id?: string;
    category_id?: string;
    branch_id?: string;
    net_weight?: number;
    components: ProductComponentLike[];
  }): Promise<ProductPriceBreakup> {
    const [snapshot, billingConfig] = await Promise.all([
      this.getRatesSnapshot(),
      this.getBranchBillingConfig(input.branch_id),
    ]);

    return this.computeProductBreakupFromData(
      {
        id: input.product_id || 'preview',
        sku: input.sku || 'PREVIEW',
        category_id: input.category_id,
        net_weight: input.net_weight,
        components: input.components,
      },
      snapshot,
      billingConfig,
    );
  }

  /**
   * Attaches live calculated price & price_breakup to a list of products in a single rate/config lookup.
   */
  async enrichProductsWithPricing<T extends ProductLikeForPricing>(
    products: T[],
    branchId?: string | null,
  ): Promise<Array<T & Omit<ProductPriceBreakup, 'sku'>>> {
    if (products.length === 0) return [];

    const [snapshot, billingConfig] = await Promise.all([
      this.getRatesSnapshot(),
      this.getBranchBillingConfig(branchId),
    ]);

    const enriched: Array<T & Omit<ProductPriceBreakup, 'sku'>> = [];
    for (const product of products) {
      const breakup = await this.computeProductBreakupFromData(product, snapshot, billingConfig);
      this.productPriceCache.set(`${product.id}::${branchId || 'GLOBAL'}`, breakup);
      enriched.push({
        ...product,
        price: breakup.price,
        gst_rate: breakup.gst_rate,
        rounding_mode: breakup.rounding_mode,
        rounding_amount: breakup.rounding_amount,
        price_breakup: breakup.price_breakup,
        metal_rate: breakup.metal_rate ?? null,
        ...(breakup.rate_missing ? { rate_missing: breakup.rate_missing } : {}),
        making_source: breakup.making_source,
        making_rule_id: breakup.making_rule_id,
        discount_rule_id: breakup.discount_rule_id,
      });
    }

    return enriched;
  }

  /**
   * Unified line-item pricing shared across POS invoices, pending invoices, quotations, and previews.
   *
   * With enforceManualOverridePolicy, a typed rate or charge counts only for a manager and above; anyone else gets
   * the calculated price. GST always comes from the rules. requireReason also asks the manager why.
   */
  async computeLineItemsPricing(
    items: LinePricingInput[],
    options?: {
      branchId?: string | null;
      billingConfig?: EffectiveBillingConfig;
      overallDiscountPercent?: number;
      actorRole?: string;
      enforceManualOverridePolicy?: boolean;
      requireReason?: boolean;
      /** Quotations: staff may type making and stone charges for a custom order, but not the rate */
      allowTypedCharges?: boolean;
    },
  ): Promise<BatchLinePricingResult> {
    const billingConfig =
      options?.billingConfig ?? (await this.getBranchBillingConfig(options?.branchId));
    const snapshot = await this.getRatesSnapshot();
    const enforce = Boolean(options?.enforceManualOverridePolicy);
    const privileged = !options?.actorRole || RATE_OVERRIDE_PRIVILEGED_ROLES.has(options.actorRole);
    const mayTypeRate = !enforce || privileged;
    const mayTypeCharges = mayTypeRate || Boolean(options?.allowTypedCharges);

    const computedItems: LinePricingComputed[] = [];
    const totals = { subtotal: 0, making: 0, stone: 0, discount: 0, typedDiscount: 0, gst: 0, gold: 0 };

    for (const item of items) {
      const qty = Math.max(1, Math.round(item.quantity || 1));
      const material = (item.material || 'GOLD').trim().toUpperCase();
      const purity = (item.purity || '22K').trim().toUpperCase();
      const netWt = item.net_weight_gm ?? item.gross_weight_gm ?? 0;
      const grossWt = item.gross_weight_gm ?? netWt;
      const diamondWt = item.diamond_weight_ct ?? 0;
      const held = item.held;
      const scope = {
        product_id: item.product_id,
        category_id: item.category_id,
        material,
        purity,
        branch_id: options?.branchId ?? billingConfig.branch_id,
      };

      const fixedPrice = held ? held.fixed_price : item.auto?.fixed_price;
      if (fixedPrice !== undefined) {
        if (enforce && fixedPrice <= 0) throw new BadRequestException(`${item.item_name || 'Item'}: ${FIXED_PRICE_MISSING}`);
        const line = this.fixedLine(item, fixedPrice, {
          ...scope,
          quantity: qty,
          net_weight_gm: netWt,
          gross_weight_gm: grossWt,
          diamond_weight_ct: diamondWt,
          gst: held ? { rate: held.gst_rate, rule_id: null } : this.gstFor(snapshot, { ...scope, purity: FIXED_PURITY }, billingConfig),
          overallDiscountPercent: options?.overallDiscountPercent,
        });
        if (enforce && options?.requireReason) this.assertReason(item, line.typed_changes, item.override_reason?.trim() || held?.override_reason);
        totals.subtotal += line.metal_value;
        totals.discount += line.discount_amount;
        totals.typedDiscount += line.typed_discount;
        totals.gst += line.gst_amount;
        if (material === 'GOLD') totals.gold += netWt * qty;
        computedItems.push(line);
        continue;
      }

      // --- Rate ---
      const live = held ? null : await this.resolveComponentRate(snapshot, material, purity);
      const autoRate = held?.rate_per_gm ?? live?.ratePerBaseUnit ?? 0;
      const typedRate = mayTypeRate && item.rate_per_gm !== undefined && item.rate_per_gm > 0 ? item.rate_per_gm : undefined;
      // A bill or quotation never goes out for a purity whose price is not set, even with a typed rate
      if (enforce && netWt > 0 && autoRate <= 0 && (live || typedRate === undefined)) {
        throw new BadRequestException(setPriceFirstMessage(material, purity));
      }
      const rate = typedRate ?? autoRate;

      // --- Making charge ---
      const making = held
        ? { charge: {}, source: 'HELD' as ChargeSource, rule_id: null }
        : item.auto?.making
          ? { charge: item.auto.making, source: 'PRODUCT' as ChargeSource, rule_id: null }
          : item.applyDefaultMakingCharge
            ? this.makingFor(snapshot, scope, billingConfig)
            : { charge: {}, source: 'NONE' as ChargeSource, rule_id: null };
      const autoMaking = held ? { fixed_making_amount: held.making_charge } : { making: making.charge };
      const typedMaking = !mayTypeCharges
        ? null
        : item.making_charge !== undefined
          ? { fixed_making_amount: item.making_charge }
          : item.making_charge_percent !== undefined || (item.making_charge_fixed ?? 0) > 0
            ? { making: { percent: item.making_charge_percent, fixed: item.making_charge_fixed } }
            : null;

      // --- Stones and diamonds (one amount on a bill) ---
      const typedStone = mayTypeCharges ? item.stone_charge : undefined;
      let autoStone = held?.stone_charge ?? item.auto?.stone_charge;
      let stoneMissing = held ? null : (item.auto?.rate_missing ?? null);
      if (autoStone === undefined) {
        const needsDiamonds = diamondWt > 0 && material !== 'DIAMOND';
        const diamondRate = needsDiamonds ? this.resolveRateFromSnapshot(snapshot, 'DIAMOND', null) : null;
        if (needsDiamonds && !(diamondRate && diamondRate.ratePerBaseUnit > 0)) {
          stoneMissing = setPriceFirstMessage('DIAMOND', STANDARD_DIAMOND);
        }
        autoStone = calculatePrice({
          metals: [],
          diamonds: diamondRate ? [{ carats: diamondWt, rate: diamondRate.ratePerBaseUnit }] : [],
          quantity: qty,
          gst_rate: 0,
        }).diamond;
      }
      if (enforce && stoneMissing && typedStone === undefined) throw new BadRequestException(stoneMissing);
      const stone = typedStone === undefined ? autoStone : typedStone + (item.auto_price_diamond ? autoStone : 0);

      // --- GST and discount ---
      const gst = held
        ? { rate: held.gst_rate, rule_id: null }
        : this.gstFor(snapshot, scope, billingConfig);
      const gstRate = enforce ? gst.rate : (item.gst_rate ?? gst.rate);
      const discounts = held
        ? held.rule_discount
          ? [{ rule_id: held.rule_discount.rule_id, on: 'TOTAL' as const, method: 'FIXED' as const, value: held.rule_discount.amount / qty }]
          : []
        : matchingRules(snapshot.rules, 'DISCOUNT', scope, snapshot.categoryParents).map(discountFromRule);

      const base = { quantity: qty, discounts, gst_rate: gstRate };
      const calculated = calculatePrice({
        ...base,
        ...autoMaking,
        metals: [{ weight: netWt, rate: autoRate }],
        fixed_stone_amount: autoStone,
        gst_rate: gst.rate,
      });
      const metals = [{ weight: netWt, rate }];
      const final = calculatePrice({
        ...base,
        ...(typedMaking ?? autoMaking),
        metals,
        fixed_stone_amount: stone,
        typed_discount:
          options?.overallDiscountPercent !== undefined
            ? { percent: options.overallDiscountPercent }
            : item.discount_percent !== undefined
              ? { percent: item.discount_percent }
              : { amount: item.discount_amount },
      });

      const typedChanges = [...new Set([...(held?.typed_changes ?? []), ...(item.changed_facts ?? [])])];
      const changed = (what: string) => typedChanges.includes(what) || typedChanges.push(what);
      if (rate !== autoRate) changed('rate');
      if (typedMaking && final.making !== calculatePrice({ ...base, ...autoMaking, metals }).making) changed('making charge');
      if (final.stone !== calculated.stone) changed('stone charge');
      const reason = item.override_reason?.trim() || (held?.override_reason ?? null);
      if (enforce && options?.requireReason) this.assertReason(item, typedChanges, reason);

      const calculatedTotal = held?.calculated_total ?? calculated.total;
      const typedDiscount = final.discount_rule_id ? 0 : final.discount;
      const rateSource: LinePricingComputed['rate_source'] =
        rate !== autoRate ? 'MANUAL_OVERRIDE' : held ? 'HELD' : rate > 0 ? 'LIVE_RATE' : 'NOT_SET';
      const makingPct =
        !held && !typedMaking && making.charge.percent && !making.charge.fixed && !making.charge.per_gram
          ? making.charge.percent
          : typedMaking && 'making' in typedMaking && !typedMaking.making?.fixed
            ? (typedMaking.making?.percent ?? 0)
            : final.metal > 0
              ? Number(((final.making / final.metal) * 100).toFixed(2))
              : 0;

      totals.subtotal += final.metal;
      totals.making += final.making;
      totals.stone += final.stone;
      totals.discount += final.discount;
      totals.typedDiscount += typedDiscount;
      totals.gst += final.gst;
      if (material === 'GOLD' || material === 'DIAMOND') totals.gold += netWt * qty;

      computedItems.push({
        material,
        purity,
        quantity: qty,
        net_weight_gm: netWt,
        gross_weight_gm: grossWt,
        diamond_weight_ct: diamondWt,
        rate_per_gm: rate,
        rate_source: rateSource,
        metal_value: final.metal,
        making_charge: final.making,
        making_charge_percent: makingPct,
        stone_charge: final.stone,
        discount_amount: final.discount,
        taxable_amount: final.taxable,
        gst_rate: gstRate,
        gst_amount: final.gst,
        line_total: final.total,
        typed_discount: typedDiscount,
        typed_changes: typedChanges,
        calculated_total: calculatedTotal,
        snapshot: {
          engine: ENGINE_VERSION,
          priced_at: held?.priced_at ?? new Date().toISOString(),
          quantity: qty,
          net_weight_gm: netWt,
          gross_weight_gm: grossWt,
          diamond_weight_ct: diamondWt,
          rate_per_gm: rate,
          rate_source: rateSource,
          live_rate_id: live?.id ?? null,
          making: {
            source: typedChanges.includes('making charge') ? 'TYPED' : making.source,
            rule_id: making.rule_id,
            ...making.charge,
            amount: final.making,
          },
          metal_value: final.metal,
          stone_charge: final.stone,
          discount: final.discount,
          discount_rule_id: final.discount_rule_id,
          typed_discount: typedDiscount,
          gst_rate: gstRate,
          gst_rule_id: gst.rule_id,
          gst_amount: final.gst,
          line_total: final.total,
          calculated_total: calculatedTotal,
          typed_changes: typedChanges,
          reason: typedChanges.length > 0 ? reason : null,
        },
      });
    }

    const preDiscountTotal = totals.subtotal + totals.making + totals.stone;
    const rawBillTotal = computedItems.reduce((sum, item) => sum + item.line_total, 0);
    const { roundedTotal: grossBillTotal, roundingAmount } = applyInvoiceRounding(
      rawBillTotal,
      billingConfig.rounding_mode,
    );

    return {
      items: computedItems,
      subtotal: totals.subtotal,
      makingChargesTotal: totals.making,
      stoneChargesTotal: totals.stone,
      preDiscountTotal,
      discountTotal: totals.discount,
      typedDiscountTotal: totals.typedDiscount,
      taxableTotal: Math.max(0, preDiscountTotal - totals.discount),
      gstTotal: totals.gst,
      rawBillTotal,
      roundingAmount,
      grossBillTotal,
      totalGoldWeightGm: totals.gold,
      billingConfig,
    };
  }

  private assertReason(item: LinePricingInput, changes: string[], reason?: string | null) {
    if (changes.length > 0 && (reason?.length ?? 0) < 3) {
      throw new BadRequestException(
        `${item.item_name || 'Item'}: the ${changes.join(' and ')} was changed by hand. Please write the reason.`,
      );
    }
  }

  /**
   * A bill or quotation line of a Fixed product: the typed price, GST included. Weight, Live Rate, making and stone
   * charges do not count, not even typed ones; only a discount changes it.
   */
  private fixedLine(
    item: LinePricingInput,
    price: number,
    facts: {
      material: string;
      purity: string;
      quantity: number;
      net_weight_gm: number;
      gross_weight_gm: number;
      diamond_weight_ct: number;
      gst: { rate: number; rule_id: string | null };
      overallDiscountPercent?: number;
    },
  ): LinePricingComputed {
    const { held } = item;
    const full = new Prisma.Decimal(price).times(facts.quantity).toNumber();
    const percent = facts.overallDiscountPercent ?? item.discount_percent;
    const split = splitFixedPrice(full, facts.gst.rate, percent !== undefined ? { percent } : { amount: item.discount_amount });
    const typedChanges = [...new Set([...(held?.typed_changes ?? []), ...(item.changed_facts ?? [])])];
    const calculatedTotal = held?.calculated_total ?? full;
    const rateSource: LinePricingComputed['rate_source'] = held ? 'HELD' : price > 0 ? 'FIXED_PRICE' : 'NOT_SET';
    const common = {
      quantity: facts.quantity,
      net_weight_gm: facts.net_weight_gm,
      gross_weight_gm: facts.gross_weight_gm,
      diamond_weight_ct: facts.diamond_weight_ct,
      rate_per_gm: 0,
      rate_source: rateSource,
      metal_value: split.subtotal,
      stone_charge: 0,
      gst_rate: facts.gst.rate,
      gst_amount: split.gst,
      line_total: split.total,
      typed_discount: split.typed_discount,
      typed_changes: typedChanges,
      calculated_total: calculatedTotal,
      fixed_price: price,
    };
    return {
      ...common,
      material: facts.material,
      purity: facts.purity,
      making_charge: 0,
      making_charge_percent: 0,
      discount_amount: split.discount,
      taxable_amount: split.taxable,
      snapshot: {
        engine: ENGINE_VERSION,
        priced_at: held?.priced_at ?? new Date().toISOString(),
        ...common,
        live_rate_id: null,
        making: { source: 'NONE', rule_id: null, amount: 0 },
        discount: split.discount,
        discount_rule_id: null,
        discount_incl_gst: split.discount_incl_gst,
        gst_rule_id: facts.gst.rule_id,
        reason: typedChanges.length > 0 ? item.override_reason?.trim() || (held?.override_reason ?? null) : null,
      },
    };
  }

  /**
   * Derives default making, stone, and diamond pricing rules from a JewelleryPiece and its linked Product.
   */
  async resolvePiecePricingDefaults(
    piece: {
      material?: string | null;
      diamond_weight_ct?: number | null;
      making_charge_pct?: number | null;
      making_charge_fixed?: number | null;
      stone_charge?: number | null;
      product?: { components?: ProductComponentLike[] } | null;
    } | null | undefined,
    existingSnapshot?: RatesSnapshot,
  ): Promise<PieceChargeDefaults> {
    if (!piece) {
      return { stone_charge: 0, diamond_weight_ct: 0 };
    }

    const components = piece.product?.components ?? [];
    let making: MakingCharge | null =
      piece.making_charge_pct != null || piece.making_charge_fixed != null
        ? { percent: piece.making_charge_pct, fixed: piece.making_charge_fixed }
        : null;
    let stoneFixed = piece.stone_charge ?? 0;
    let diamonds: Array<{ carats: number; purity: string | null }> = [];

    let productMaking: MakingCharge | null = null;
    let productStone = 0;
    for (const comp of components) {
      const compType = (comp.component_type || '').trim().toUpperCase();
      if (compType === 'MAKING' || compType === 'MAKING_CHARGE') productMaking = addMaking(productMaking, comp);
      else if (compType === 'STONE' || compType === 'OTHER') productStone += comp.fixed_charge || 0;
      else if (compType === 'DIAMOND' && comp.weight) {
        diamonds.push({ carats: this.normalizeWeightToBaseUnit(comp.weight, comp.weight_unit, 'CT'), purity: comp.purity ?? null });
      }
    }
    making = productMaking ?? making;
    if (productStone > 0) stoneFixed = productStone;
    if (diamonds.length === 0 && (piece.diamond_weight_ct ?? 0) > 0) diamonds = [{ carats: piece.diamond_weight_ct!, purity: null }];

    const fixedPrice = fixedPriceOf(components);
    if (fixedPrice !== undefined) {
      return { fixed_price: fixedPrice, stone_charge: 0, diamond_weight_ct: diamonds.reduce((sum, d) => sum + d.carats, 0) };
    }

    let rateMissing: string | null = null;
    let diamondValue = 0;
    if (diamonds.length > 0 && (piece.material || 'GOLD').trim().toUpperCase() !== 'DIAMOND') {
      const snapshot = existingSnapshot ?? (await this.getRatesSnapshot());
      const priced = diamonds.map((d) => {
        const rate = this.resolveRateFromSnapshot(snapshot, 'DIAMOND', d.purity);
        if (!rate || rate.ratePerBaseUnit <= 0) rateMissing ??= setPriceFirstMessage('DIAMOND', d.purity || STANDARD_DIAMOND);
        return { carats: d.carats, rate: rate?.ratePerBaseUnit ?? 0 };
      });
      diamondValue = calculatePrice({ metals: [], diamonds: priced, gst_rate: 0 }).diamond;
    }

    return {
      making_charge_percent: making?.percent ?? undefined,
      making_charge_fixed: making?.fixed ?? undefined,
      making_charge_per_gram: making?.per_gram ?? undefined,
      stone_charge: Math.round(stoneFixed) + diamondValue,
      diamond_weight_ct: diamonds.reduce((sum, d) => sum + d.carats, 0),
      rate_missing: rateMissing,
    };
  }

  /** The charges of a piece in the form computeLineItemsPricing compares typed values with. */
  autoCharges(defaults: PieceChargeDefaults): NonNullable<LinePricingInput['auto']> {
    const making = {
      percent: defaults.making_charge_percent,
      fixed: defaults.making_charge_fixed,
      per_gram: defaults.making_charge_per_gram,
    };
    return {
      ...(Object.values(making).some((v) => v !== undefined) ? { making } : {}),
      stone_charge: defaults.stone_charge,
      rate_missing: defaults.rate_missing,
      ...(defaults.fixed_price !== undefined ? { fixed_price: defaults.fixed_price } : {}),
    };
  }

  /**
   * Prices the items of the billing screen. The result is what the bill will charge for this user: typed rates and
   * charges count only for a manager, and the items of a pending bill keep their price for 24 hours.
   */
  async previewLineItemsWithPieces(
    items: Array<LinePricingInput & { piece_id?: string; product_id?: string }>,
    options?: {
      branchId?: string | null;
      overallDiscountPercent?: number;
      actorRole?: string;
      pendingInvoiceId?: string;
    },
  ): Promise<BatchLinePricingResult> {
    const ids = (key: 'piece_id' | 'product_id') => [...new Set(items.map((i) => i[key]).filter((id): id is string => Boolean(id)))];
    const pieceIds = ids('piece_id');
    const productIds = ids('product_id');
    const [pieces, products, saved] = await Promise.all([
      pieceIds.length > 0
        ? (this.prisma.jewelleryPiece?.findMany?.({
            where: { id: { in: pieceIds } },
            include: { product: { include: { components: true } } },
          }) ?? [])
        : [],
      productIds.length > 0
        ? (this.prisma.product?.findMany?.({ where: { id: { in: productIds } }, include: { components: true } }) ?? [])
        : [],
      options?.pendingInvoiceId
        ? (this.prisma.jewelleryInvoiceItem?.findMany?.({
            where: { invoice_id: options.pendingInvoiceId, invoice: { is_finalized: false } },
          }) ?? [])
        : [],
    ]);

    const inputs: LinePricingInput[] = [];
    for (const item of items) {
      const piece = pieces.find((p) => p.id === item.piece_id);
      const product = piece?.product ?? products.find((p) => p.id === item.product_id) ?? null;
      inputs.push(await this.billLine(item, piece, product, { saved, actorRole: options?.actorRole }));
    }
    return this.computeLineItemsPricing(inputs, {
      branchId: options?.branchId,
      overallDiscountPercent: options?.overallDiscountPercent,
      actorRole: options?.actorRole,
      enforceManualOverridePolicy: true,
    });
  }

  /**
   * One line of a bill or bill preview: the facts come from the tagged piece, the charges from the piece or its
   * product, and typed values are kept apart so they can be checked. A cashier cannot change the facts of a piece.
   */
  async billLine(
    item: LinePricingInput,
    piece: (Parameters<PricingEngineService['resolvePiecePricingDefaults']>[0] & PieceFacts) | null | undefined,
    product: { id: string; category_id?: string | null; components?: ProductComponentLike[] } | null | undefined,
    options: { saved?: SavedBillItem[]; actorRole?: string },
  ): Promise<LinePricingInput> {
    const defaults =
      piece || product?.components?.length
        ? await this.resolvePiecePricingDefaults(piece ?? { material: item.material, diamond_weight_ct: item.diamond_weight_ct, product })
        : null;
    const privileged = !options.actorRole || RATE_OVERRIDE_PRIVILEGED_ROLES.has(options.actorRole);
    const changed: string[] = [];
    /** The piece's own value, unless a manager typed another one. */
    const fact = <T>(label: string, own: T | null | undefined, typed: T | undefined): T | undefined => {
      if (own === null || own === undefined) return typed;
      if (typed === undefined || typed === own || !privileged) return own;
      changed.push(label);
      return typed;
    };
    const upper = (v?: string | null) => v?.trim().toUpperCase() || undefined;

    const netOwn = piece ? (piece.actual_net_weight_gm ?? piece.net_gold_weight_gm) : undefined;
    const facts = {
      material: fact('metal', upper(piece?.material), upper(item.material)) ?? 'GOLD',
      purity: fact('purity', upper(piece?.purity), upper(item.purity)) ?? '22K',
      quantity: piece ? 1 : Math.max(1, Math.round(item.quantity || 1)),
      net_weight_gm: fact('net weight', netOwn, item.net_weight_gm) ?? item.gross_weight_gm ?? 0,
      gross_weight_gm: item.gross_weight_gm ?? piece?.actual_gross_weight_gm ?? piece?.gross_weight_gm,
      diamond_weight_ct: defaults ? defaults.diamond_weight_ct : (item.diamond_weight_ct ?? 0),
    };
    const name = item.item_name?.trim() || piece?.item_name;
    const hold = applyPriceHold(options.saved ?? [], {
      ...item,
      ...facts,
      piece_id: piece?.id,
      item_name: name,
    });
    return {
      ...item,
      ...facts,
      ...hold.typed,
      item_name: name,
      held: hold.held,
      product_id: product?.id ?? item.product_id,
      category_id: product?.category_id,
      auto: defaults ? this.autoCharges(defaults) : undefined,
      changed_facts: changed,
      applyDefaultMakingCharge: true,
    };
  }

  /**
   * Computes live pricing breakup for a tagged JewelleryPiece using its verified weights, linked Product rules & branch BillingConfig.
   */
  async calculatePiecePriceBreakup(
    pieceId: string,
    options?: { branchId?: string | null; actorRole?: string },
  ) {
    const piece = await this.prisma.jewelleryPiece.findUnique({
      where: { id: pieceId },
      select: {
        id: true,
        piece_code: true,
        barcode: true,
        item_name: true,
        material: true,
        purity: true,
        gross_weight_gm: true,
        net_gold_weight_gm: true,
        stone_weight_gm: true,
        diamond_weight_ct: true,
        actual_gross_weight_gm: true,
        actual_net_weight_gm: true,
        current_branch_id: true,
        product_id: true,
        category_id: true,
        making_charge_pct: true,
        making_charge_fixed: true,
        stone_charge: true,
        product: { select: { components: true, category_id: true } },
      },
    });

    if (!piece) {
      throw new NotFoundException(`Jewellery piece '${pieceId}' not found`);
    }

    const effectiveBranchId = options?.branchId ?? piece.current_branch_id;
    const netWeightGm = piece.actual_net_weight_gm ?? piece.net_gold_weight_gm;
    const grossWeightGm = piece.actual_gross_weight_gm ?? piece.gross_weight_gm;
    const defaults = await this.resolvePiecePricingDefaults(piece);

    const result = await this.computeLineItemsPricing(
      [
        {
          item_name: piece.item_name,
          material: piece.material,
          purity: piece.purity,
          quantity: 1,
          net_weight_gm: netWeightGm,
          gross_weight_gm: grossWeightGm,
          stone_weight_gm: piece.stone_weight_gm,
          diamond_weight_ct: defaults.diamond_weight_ct,
          product_id: piece.product_id,
          category_id: piece.product?.category_id ?? piece.category_id,
          auto: this.autoCharges(defaults),
          applyDefaultMakingCharge: true,
        },
      ],
      {
        branchId: effectiveBranchId,
        actorRole: options?.actorRole,
      },
    );

    return {
      piece: {
        id: piece.id,
        piece_code: piece.piece_code,
        barcode: piece.barcode,
        item_name: piece.item_name,
        material: piece.material,
        purity: piece.purity,
        gross_weight_gm: grossWeightGm,
        net_weight_gm: netWeightGm,
        diamond_weight_ct: defaults.diamond_weight_ct,
        product_id: piece.product_id,
      },
      line: result.items[0],
      ...result,
    };
  }

  /**
   * Refreshes rate/config caches and recalculates breakups for all products matching the changed rate.
   */
  async recalculateAffectedProducts(material?: string | null, purity?: string | null) {
    this.logger.log(
      `Recalculating products affected by rate change for ${material ?? 'ALL'} ${purity ?? ''}`,
    );

    this.invalidateCache();

    const productComponentDelegate = (this.prisma as unknown as {
      productComponent?: {
        findMany?: (args: unknown) => Promise<Array<{ product_id: string }>>;
      };
    }).productComponent;

    const whereClause: Record<string, unknown> = {};
    if (material) {
      whereClause.material = { equals: material.trim(), mode: 'insensitive' };
    }
    if (purity) {
      whereClause.purity = { equals: purity.trim(), mode: 'insensitive' };
    }

    const affectedComponents =
      productComponentDelegate && typeof productComponentDelegate.findMany === 'function'
        ? await productComponentDelegate.findMany({
            where: whereClause,
            select: { product_id: true },
          })
        : [];

    const uniqueProductIds = [...new Set(affectedComponents.map((c) => c.product_id))];
    this.logger.log(`Found ${uniqueProductIds.length} products to recalculate.`);

    if (uniqueProductIds.length === 0) {
      return { updated_count: 0 };
    }

    const productDelegate = (this.prisma as unknown as {
      product?: {
        findMany?: (args: unknown) => Promise<ProductLikeForPricing[]>;
      };
    }).product;

    if (productDelegate && typeof productDelegate.findMany === 'function') {
      const [products, snapshot, billingConfig] = await Promise.all([
        productDelegate.findMany({
          where: { id: { in: uniqueProductIds }, is_deleted: false },
          include: { components: true },
        }),
        this.getRatesSnapshot(true),
        this.getBranchBillingConfig(null),
      ]);

      for (const product of products) {
        const breakup = await this.computeProductBreakupFromData(product, snapshot, billingConfig);
        this.productPriceCache.set(`${product.id}::GLOBAL`, breakup);
      }

      return { updated_count: products.length };
    }

    // Fallback for mocked tests that only stub product.findUnique
    for (const productId of uniqueProductIds) {
      await this.calculatePriceBreakup(productId);
    }

    return { updated_count: uniqueProductIds.length };
  }
}

/** What a tagged piece itself says; nobody below a manager can bill it differently. */
interface PieceFacts {
  id: string;
  item_name?: string;
  purity?: string | null;
  gross_weight_gm?: number;
  net_gold_weight_gm?: number;
  actual_gross_weight_gm?: number | null;
  actual_net_weight_gm?: number | null;
}

/** Adds up the making components of a product. A component with all values 0 still means "no making charge". */
function addMaking(total: MakingCharge | null, comp: ProductComponentLike): MakingCharge {
  return {
    percent: (total?.percent ?? 0) + (comp.percentage_charge || 0),
    per_gram: (total?.per_gram ?? 0) + (comp.per_gram_charge || 0),
    fixed: (total?.fixed ?? 0) + (comp.fixed_charge || 0),
  };
}
