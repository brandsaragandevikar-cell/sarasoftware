import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Role, RoundingMode, Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { applyInvoiceRounding } from '../common/utils/document-series.util';
import { normalizeRatePerBaseUnit } from '../common/utils/metal-rate.util';
import { setPriceFirstMessage } from '../common/utils/rate-rules.util';
import type {
  ActiveRateRecord,
  BatchLinePricingResult,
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
const FALLBACK_GOLD_22K_RATE = 7100;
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
  private billingConfigCache = new Map<string, { config: EffectiveBillingConfig; fetchedAt: number }>();
  private productPriceCache = new Map<string, ProductPriceBreakup>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Clears cached rates, billing config, and computed product prices after any master/rate update.
   */
  invalidateCache(): void {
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

    const resolved: EffectiveBillingConfig = globalCfg
      ? {
          branch_id: globalCfg.branch_id ?? null,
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
      : { ...DEFAULT_BILLING_CONFIG };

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

    const metalRateDelegate = (this.prisma as unknown as {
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

    const purityMasterDelegate = (this.prisma as unknown as {
      purityMaster?: {
        findMany?: (args: unknown) => Promise<
          Array<{ material: string; purity: string; fineness_pct: number }>
        >;
      };
    }).purityMaster;

    const [rawRates, rawPurities] = await Promise.all([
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
      fetchedAt: Date.now(),
    };

    if (metalRateDelegate && typeof metalRateDelegate.findMany === 'function') {
      this.ratesSnapshotCache = snapshot;
    }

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
   * derivation from 24K gold and optional legacy seed fallback for billing flows.
   */
  resolveRateFromSnapshot(
    snapshot: RatesSnapshot,
    material: string,
    purity?: string | null,
    options?: { allowSeedFallback?: boolean },
  ): ActiveRateRecord | null {
    const mat = material.trim().toUpperCase();
    const pur = (purity || '').trim().toUpperCase();

    if (pur) {
      const exact = snapshot.rates.find((r) => r.material === mat && r.purity === pur);
      if (exact) return exact;
    }

    if (mat === 'DIAMOND') {
      const anyDiamond = snapshot.rates.find((r) => r.material === 'DIAMOND');
      if (anyDiamond) return anyDiamond;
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

    if (options?.allowSeedFallback && mat === 'GOLD' && pur === '22K') {
      return {
        id: 'fallback-gold-22k',
        material: 'GOLD',
        purity: '22K',
        rate: FALLBACK_GOLD_22K_RATE,
        unit: 'GM',
        ratePerBaseUnit: FALLBACK_GOLD_22K_RATE,
        baseUnit: 'GM',
        currency: 'INR',
        effective_from: new Date(),
      };
    }

    return null;
  }

  /** "Set the price first" text when this metal's Live Rate is 0 (not in use), else null. */
  private rateMissingMessage(snapshot: RatesSnapshot, material: string, purity: string): string | null {
    if (!material || !purity || material === 'DIAMOND') return null;
    const rate = this.resolveRateFromSnapshot(snapshot, material, purity);
    return rate && rate.ratePerBaseUnit <= 0 ? setPriceFirstMessage(material, purity) : null;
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
    options?: { allowSeedFallback?: boolean },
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
      const matched = this.resolveRateFromSnapshot(snapshot, mat, pur, options);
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

    if (options?.allowSeedFallback && mat === 'GOLD' && pur === '22K') {
      return FALLBACK_GOLD_22K_RATE;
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

    if (!metalRateDelegate || typeof metalRateDelegate.findFirst !== 'function') {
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
    let metalValue = 0;
    let diamondValue = 0;
    let makingCharge = 0;
    let stoneCharge = 0;
    let otherCharge = 0;
    let rateMissing: string | null = null;

    const components = product.components ?? [];

    // Pass 1: Material values (metal, diamond, stone, other)
    for (const comp of components) {
      const compType = (comp.component_type || '').trim().toUpperCase();
      switch (compType) {
        case 'METAL': {
          const parsed = this.parseMaterialAndPurity(comp.material, comp.purity, comp.rate_source);
          if (!parsed.material || !parsed.purity || !comp.weight) break;
          rateMissing ??= this.rateMissingMessage(snapshot, parsed.material, parsed.purity);
          const rate = await this.resolveComponentRate(snapshot, parsed.material, parsed.purity);
          if (rate) {
            const normalizedWeight = this.normalizeWeightToBaseUnit(
              comp.weight,
              comp.weight_unit,
              rate.baseUnit,
            );
            metalValue += normalizedWeight * rate.ratePerBaseUnit;
          }
          break;
        }
        case 'DIAMOND': {
          if (!comp.weight) break;
          const parsed = this.parseMaterialAndPurity(
            comp.material || 'DIAMOND',
            comp.purity,
            comp.rate_source,
          );
          const rate = await this.resolveComponentRate(
            snapshot,
            'DIAMOND',
            parsed.purity || undefined,
          );
          if (rate) {
            const normalizedWeight = this.normalizeWeightToBaseUnit(
              comp.weight,
              comp.weight_unit,
              rate.baseUnit,
            );
            diamondValue += normalizedWeight * rate.ratePerBaseUnit;
          }
          break;
        }
        case 'STONE': {
          if (comp.fixed_charge) stoneCharge += comp.fixed_charge;
          break;
        }
        case 'OTHER': {
          if (comp.fixed_charge) otherCharge += comp.fixed_charge;
          break;
        }
      }
    }

    // Charges alone would be a wrong, very low price: show no price until the rate is set
    if (rateMissing) {
      metalValue = 0;
      diamondValue = 0;
      stoneCharge = 0;
      otherCharge = 0;
    }

    // Pass 2: Making charges (percentage applies on metal value only per Indian jewellery convention)
    for (const comp of rateMissing ? [] : components) {
      const compType = (comp.component_type || '').trim().toUpperCase();
      if (compType === 'MAKING' || compType === 'MAKING_CHARGE') {
        if (comp.fixed_charge) {
          makingCharge += comp.fixed_charge;
        }
        if (comp.percentage_charge) {
          makingCharge += (metalValue * comp.percentage_charge) / 100;
        }
      }
    }

    const subtotal = metalValue + diamondValue + makingCharge + stoneCharge + otherCharge;
    const gstRate = billingConfig.default_gst_rate ?? 3;
    const rawGst = (subtotal * gstRate) / 100;
    const rawTotal = subtotal + rawGst;
    const { roundedTotal, roundingAmount } = applyInvoiceRounding(
      rawTotal,
      billingConfig.rounding_mode,
    );

    return {
      sku: product.sku,
      price: roundedTotal,
      gst_rate: gstRate,
      rounding_mode: billingConfig.rounding_mode,
      rounding_amount: roundingAmount,
      price_breakup: {
        gold: Math.round(metalValue),
        diamond: Math.round(diamondValue),
        making: Math.round(makingCharge),
        stone: Math.round(stoneCharge),
        other: Math.round(otherCharge),
        subtotal: Math.round(subtotal),
        gst_rate: gstRate,
        gst: Math.round(rawGst),
        rounding: roundingAmount,
        total: roundedTotal,
      },
      ...(rateMissing ? { rate_missing: rateMissing } : {}),
    };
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
    branch_id?: string;
    components: ProductComponentLike[];
  }): Promise<ProductPriceBreakup> {
    const [snapshot, billingConfig] = await Promise.all([
      this.getRatesSnapshot(),
      this.getBranchBillingConfig(input.branch_id),
    ]);

    return this.computeProductBreakupFromData(
      {
        id: 'preview',
        sku: input.sku || 'PREVIEW',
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
        ...(breakup.rate_missing ? { rate_missing: breakup.rate_missing } : {}),
      });
    }

    return enriched;
  }

  /**
   * Unified line-item pricing kernel shared across POS invoices, pending invoices, quotations, and previews.
   */
  async computeLineItemsPricing(
    items: LinePricingInput[],
    options?: {
      branchId?: string | null;
      billingConfig?: EffectiveBillingConfig;
      overallDiscountPercent?: number;
      actorRole?: string;
      enforceManualOverridePolicy?: boolean;
    },
  ): Promise<BatchLinePricingResult> {
    const billingConfig =
      options?.billingConfig ?? (await this.getBranchBillingConfig(options?.branchId));
    const snapshot = await this.getRatesSnapshot();

    const canOverrideRate =
      billingConfig.allow_manual_rate_override !== false ||
      (options?.actorRole ? RATE_OVERRIDE_PRIVILEGED_ROLES.has(options.actorRole) : true);

    const computedItems: LinePricingComputed[] = [];
    let subtotal = 0;
    let makingChargesTotal = 0;
    let stoneChargesTotal = 0;
    let discountTotal = 0;
    let gstTotal = 0;
    let totalGoldWeightGm = 0;

    for (const item of items) {
      const qty = Math.max(1, Math.round(item.quantity || 1));
      const material = (item.material || 'GOLD').trim().toUpperCase();
      const purity = (item.purity || '22K').trim().toUpperCase();
      const netWt = item.net_weight_gm ?? item.gross_weight_gm ?? 0;
      const grossWt = item.gross_weight_gm ?? netWt;
      const diamondWt = item.diamond_weight_ct ?? 0;

      // A bill or quotation never goes out for a purity whose price is not set, even with a typed rate
      if (options?.enforceManualOverridePolicy && netWt > 0) {
        const missing = this.rateMissingMessage(snapshot, material, purity);
        if (missing) throw new BadRequestException(missing);
      }

      const requestedManualRate =
        item.rate_per_gm !== undefined && item.rate_per_gm > 0 ? item.rate_per_gm : undefined;

      let ratePerGm = 0;
      let rateSource: LinePricingComputed['rate_source'] = 'LIVE_RATE';

      if (requestedManualRate !== undefined && (!options?.enforceManualOverridePolicy || canOverrideRate)) {
        ratePerGm = requestedManualRate;
        rateSource = 'MANUAL_OVERRIDE';
      } else {
        const snapshotRate = this.resolveRateFromSnapshot(snapshot, material, purity);
        if (snapshotRate) {
          ratePerGm = snapshotRate.ratePerBaseUnit;
          rateSource = 'LIVE_RATE';
        } else {
          const lookedUp = await this.lookupRatePerGram(material, purity, {
            allowSeedFallback: true,
          });
          if (lookedUp > 0) {
            ratePerGm = lookedUp;
            rateSource = lookedUp === FALLBACK_GOLD_22K_RATE ? 'FALLBACK_DEFAULT' : 'LIVE_RATE';
          } else if (requestedManualRate !== undefined) {
            ratePerGm = requestedManualRate;
            rateSource = 'MANUAL_OVERRIDE';
          }
        }
      }

      const metalVal = Math.round(netWt * ratePerGm * qty);
      let makingVal = 0;
      let effectiveMakingPct = 0;

      if (item.making_charge !== undefined) {
        makingVal = Math.round(item.making_charge);
        effectiveMakingPct = metalVal > 0 ? Number(((makingVal / metalVal) * 100).toFixed(2)) : 0;
      } else if (item.making_charge_percent !== undefined) {
        effectiveMakingPct = item.making_charge_percent;
        makingVal = Math.round(
          (metalVal * effectiveMakingPct) / 100 + (item.making_charge_fixed || 0) * qty,
        );
      } else if (item.making_charge_fixed !== undefined && item.making_charge_fixed > 0) {
        makingVal = Math.round(item.making_charge_fixed * qty);
        effectiveMakingPct = metalVal > 0 ? Number(((makingVal / metalVal) * 100).toFixed(2)) : 0;
      } else if (item.applyDefaultMakingCharge) {
        effectiveMakingPct = billingConfig.default_making_charge_pct || 0;
        makingVal = Math.round((metalVal * effectiveMakingPct) / 100);
      }

      let stoneVal = Math.round(item.stone_charge || 0);
      if (
        (item.auto_price_diamond || item.stone_charge === undefined) &&
        diamondWt > 0 &&
        material !== 'DIAMOND'
      ) {
        const diamondRate = this.resolveRateFromSnapshot(snapshot, 'DIAMOND', null);
        if (diamondRate) {
          stoneVal += Math.round(diamondWt * diamondRate.ratePerBaseUnit * qty);
        }
      }
      const lineBase = metalVal + makingVal + stoneVal;

      const discVal =
        options?.overallDiscountPercent !== undefined
          ? Math.round((lineBase * options.overallDiscountPercent) / 100)
          : item.discount_percent !== undefined
            ? Math.round((lineBase * item.discount_percent) / 100)
            : Math.round(item.discount_amount || 0);

      const taxable = Math.max(0, lineBase - discVal);
      const gstRate = item.gst_rate ?? billingConfig.default_gst_rate ?? 3;
      const gstVal = Math.round((taxable * gstRate) / 100);
      const lineTotal = taxable + gstVal;

      subtotal += metalVal;
      makingChargesTotal += makingVal;
      stoneChargesTotal += stoneVal;
      discountTotal += discVal;
      gstTotal += gstVal;
      if (material === 'GOLD' || material === 'DIAMOND') {
        totalGoldWeightGm += netWt * qty;
      }

      computedItems.push({
        material,
        purity,
        quantity: qty,
        net_weight_gm: netWt,
        gross_weight_gm: grossWt,
        diamond_weight_ct: diamondWt,
        rate_per_gm: ratePerGm,
        rate_source: rateSource,
        metal_value: metalVal,
        making_charge: makingVal,
        making_charge_percent: effectiveMakingPct,
        stone_charge: stoneVal,
        discount_amount: discVal,
        taxable_amount: taxable,
        gst_rate: gstRate,
        gst_amount: gstVal,
        line_total: lineTotal,
      });
    }

    const preDiscountTotal = subtotal + makingChargesTotal + stoneChargesTotal;
    const taxableTotal = Math.max(0, preDiscountTotal - discountTotal);
    const rawBillTotal = computedItems.reduce((sum, item) => sum + item.line_total, 0);
    const { roundedTotal: grossBillTotal, roundingAmount } = applyInvoiceRounding(
      rawBillTotal,
      billingConfig.rounding_mode,
    );

    return {
      items: computedItems,
      subtotal,
      makingChargesTotal,
      stoneChargesTotal,
      preDiscountTotal,
      discountTotal,
      taxableTotal,
      gstTotal,
      rawBillTotal,
      roundingAmount,
      grossBillTotal,
      totalGoldWeightGm,
      billingConfig,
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
    let makingPercent = piece.making_charge_pct ?? undefined;
    let makingFixed = piece.making_charge_fixed ?? undefined;
    let stoneFixed = piece.stone_charge ?? 0;
    let diamondCt = piece.diamond_weight_ct ?? 0;

    if (components.length > 0) {
      let compMakingPct = 0;
      let compMakingFixed = 0;
      let hasMakingComp = false;
      let compStoneFixed = 0;
      let hasStoneComp = false;
      let compDiamondCt = 0;

      for (const comp of components) {
        const compType = (comp.component_type || '').trim().toUpperCase();
        if (compType === 'MAKING' || compType === 'MAKING_CHARGE') {
          hasMakingComp = true;
          if (comp.percentage_charge) compMakingPct += comp.percentage_charge;
          if (comp.fixed_charge) compMakingFixed += comp.fixed_charge;
        } else if (compType === 'STONE' || compType === 'OTHER') {
          if (comp.fixed_charge) {
            hasStoneComp = true;
            compStoneFixed += comp.fixed_charge;
          }
        } else if (compType === 'DIAMOND' && comp.weight) {
          compDiamondCt += this.normalizeWeightToBaseUnit(comp.weight, comp.weight_unit, 'CT');
        }
      }

      if (hasMakingComp) {
        makingPercent = compMakingPct;
        makingFixed = compMakingFixed;
      }
      if (hasStoneComp) {
        stoneFixed = compStoneFixed;
      }
      if (compDiamondCt > 0) {
        diamondCt = compDiamondCt;
      }
    }

    let diamondValue = 0;
    const mat = (piece.material || 'GOLD').trim().toUpperCase();
    if (diamondCt > 0 && mat !== 'DIAMOND') {
      const snapshot = existingSnapshot ?? (await this.getRatesSnapshot());
      const diamondRate = this.resolveRateFromSnapshot(snapshot, 'DIAMOND', null);
      if (diamondRate) {
        diamondValue = Math.round(diamondCt * diamondRate.ratePerBaseUnit);
      }
    }

    return {
      making_charge_percent: makingPercent,
      making_charge_fixed: makingFixed,
      stone_charge: Math.round(stoneFixed + diamondValue),
      diamond_weight_ct: diamondCt,
    };
  }

  /**
   * Resolves piece metadata when preview items reference piece_id, then runs unified line pricing.
   */
  async previewLineItemsWithPieces(
    items: Array<LinePricingInput & { piece_id?: string }>,
    options?: {
      branchId?: string | null;
      overallDiscountPercent?: number;
      actorRole?: string;
    },
  ): Promise<BatchLinePricingResult> {
    const pieceIds = items
      .map((i) => i.piece_id)
      .filter((id): id is string => Boolean(id));

    type PiecePreviewRow = {
      id: string;
      item_name: string;
      material: string;
      purity: string;
      gross_weight_gm: number;
      net_gold_weight_gm: number;
      stone_weight_gm: number;
      diamond_weight_ct: number;
      actual_gross_weight_gm: number | null;
      actual_net_weight_gm: number | null;
      making_charge_pct?: number | null;
      making_charge_fixed?: number | null;
      stone_charge?: number | null;
      product?: { components?: ProductComponentLike[] } | null;
    };

    const piecesById = new Map<string, PiecePreviewRow>();

    const pieceDelegate = (this.prisma as unknown as {
      jewelleryPiece?: {
        findMany?: (args: unknown) => Promise<PiecePreviewRow[]>;
      };
    }).jewelleryPiece;

    if (pieceIds.length > 0 && pieceDelegate && typeof pieceDelegate.findMany === 'function') {
      const pieces = await pieceDelegate.findMany({
        where: { id: { in: pieceIds } },
        select: {
          id: true,
          item_name: true,
          material: true,
          purity: true,
          gross_weight_gm: true,
          net_gold_weight_gm: true,
          stone_weight_gm: true,
          diamond_weight_ct: true,
          actual_gross_weight_gm: true,
          actual_net_weight_gm: true,
          making_charge_pct: true,
          making_charge_fixed: true,
          stone_charge: true,
          product: { select: { components: true } },
        },
      });
      for (const piece of pieces) {
        piecesById.set(piece.id, piece);
      }
    }

    const snapshot = await this.getRatesSnapshot();
    const enrichedInputs: LinePricingInput[] = [];
    for (const item of items) {
      const piece = item.piece_id ? piecesById.get(item.piece_id) : undefined;
      const defaults = await this.resolvePiecePricingDefaults(piece, snapshot);
      enrichedInputs.push({
        ...item,
        item_name: item.item_name || piece?.item_name,
        material: item.material || piece?.material,
        purity: item.purity || piece?.purity,
        net_weight_gm:
          item.net_weight_gm ?? piece?.actual_net_weight_gm ?? piece?.net_gold_weight_gm,
        gross_weight_gm:
          item.gross_weight_gm ?? piece?.actual_gross_weight_gm ?? piece?.gross_weight_gm,
        stone_weight_gm: item.stone_weight_gm ?? piece?.stone_weight_gm,
        diamond_weight_ct: item.diamond_weight_ct ?? defaults.diamond_weight_ct,
        making_charge_percent: item.making_charge_percent ?? defaults.making_charge_percent,
        making_charge_fixed: item.making_charge_fixed ?? defaults.making_charge_fixed,
        stone_charge: item.stone_charge ?? defaults.stone_charge,
        applyDefaultMakingCharge:
          item.applyDefaultMakingCharge ?? Boolean(item.piece_id || piece),
      });
    }

    return this.computeLineItemsPricing(enrichedInputs, {
      branchId: options?.branchId,
      overallDiscountPercent: options?.overallDiscountPercent,
      actorRole: options?.actorRole,
      enforceManualOverridePolicy: true,
    });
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
        making_charge_pct: true,
        making_charge_fixed: true,
        stone_charge: true,
        product: { select: { components: true } },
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
          making_charge_percent: defaults.making_charge_percent,
          making_charge_fixed: defaults.making_charge_fixed,
          stone_charge: defaults.stone_charge,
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
