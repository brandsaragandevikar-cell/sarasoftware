import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ApprovalStatus, ComponentType, PieceStatus, Prisma, Role, Status, type RateVersion } from '@prisma/client';
import { goldPurityFromText, rateLabel, rateMustBeSet } from '../common/utils/rate-rules.util';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService, STANDARD_DIAMOND } from '../pricing-engine/pricing-engine.service';
import { APPROVER_ROLES } from '../pricing-engine/pricing-rules.service';
import { ON_SALE, ProductPriceHistoryService } from '../pricing-engine/product-price-history.service';
import { WebsiteRevalidator } from '../website/website-revalidator.service';
import { CreateRateDto } from './dto/create-rate.dto';
import { RequestRateChangeDto } from './dto/rate-change.dto';
import { UpdateRateDto } from './dto/update-rate.dto';

/** A bigger change than this needs a second person. */
export const RATE_APPROVAL_PERCENT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_AHEAD_MS = 90 * DAY_MS;
const RATES_LOCK = 727003;
const TRANSACTION = { maxWait: 15_000, timeout: 60_000 };

type VersionWithPeople = RateVersion & { requested_by: { id: string; name: string }; decided_by: { id: string; name: string } | null };

function toBatch(v: VersionWithPeople) {
  return {
    batch_id: v.batch_id,
    status: v.status === ApprovalStatus.APPROVED ? ('SCHEDULED' as const) : v.status,
    effective_from: v.effective_from,
    created_at: v.created_at,
    applied_at: v.applied_at,
    reason: v.reason,
    decision_note: v.decision_note,
    requested_by: v.requested_by,
    decided_by: v.decided_by,
    changes: [] as Array<{ label: string; unit: string; old_rate: number; new_rate: number; current_rate: number }>,
  };
}

@Injectable()
export class RatesService {
  constructor(
    private prisma: PrismaService,
    private pricingEngine: PricingEngineService,
    private readonly productPrices: ProductPriceHistoryService,
    @Optional() private readonly websiteRevalidator?: WebsiteRevalidator,
  ) {}

  /** The website caches the rates; ask it to show the new ones straight away. */
  private refreshWebsite() {
    void this.websiteRevalidator?.refresh(['rates']);
  }

  /**
   * How many products (and tagged pieces without a product) are on hand in this purity.
   * Imported products have no metal component, so their purity is read from their text.
   */
  async countProductsInPurity(material: string, purity: string): Promise<number> {
    const mat = material.trim().toUpperCase();
    const pur = purity.trim().toUpperCase();
    const same = (value: string) => ({ equals: value, mode: 'insensitive' as const });
    const onHand = {
      is_deleted: false,
      status: { not: Status.INACTIVE },
      // A product whose pieces are all sold is no longer available
      OR: [
        { jewelleryPieces: { none: {} } },
        { jewelleryPieces: { some: { current_status: { not: PieceStatus.SOLD } } } },
      ],
    };
    const [withComponent, pieces, imported] = await Promise.all([
      this.prisma.product.count({
        where: {
          ...onHand,
          components: { some: { component_type: ComponentType.METAL, material: same(mat), purity: same(pur) } },
        },
      }),
      this.prisma.jewelleryPiece.count({
        where: { product_id: null, current_status: { not: PieceStatus.SOLD }, material: same(mat), purity: same(pur) },
      }),
      mat === 'GOLD'
        ? this.prisma.product.findMany({
            where: { ...onHand, components: { none: { component_type: ComponentType.METAL } } },
            select: { name: true, description: true, short_description: true, metadata: true },
          })
        : Promise.resolve([]),
    ]);
    return withComponent + pieces + imported.filter((p) => goldPurityFromText(p) === pur).length;
  }

  /** 0 means "not in use". Refused for metals that must have a price, and while products need it. */
  private async assertRateAllowed(material: string, purity: string, rate: number) {
    if (rate > 0) return;
    const label = rateLabel(material, purity);
    if (rateMustBeSet(material, purity)) {
      throw new BadRequestException(`${label} price cannot be 0. Please enter the price.`);
    }
    if (material.trim().toUpperCase() === 'DIAMOND') return;
    const count = await this.countProductsInPurity(material, purity);
    if (count > 0) {
      throw new BadRequestException(
        `${count} ${count === 1 ? 'product is' : 'products are'} available in ${label}, so its price cannot be 0. Please set the price first.`,
      );
    }
  }

  /** Purities priced 0 although products are available in them: staff are asked to set the price. */
  async findMissingPrices() {
    const zeroRates = await this.prisma.metalRate.findMany({ where: { is_active: true, rate: { lte: 0 } } });
    const rows = await Promise.all(
      zeroRates
        .filter((r) => r.material.trim().toUpperCase() !== 'DIAMOND')
        .map(async (r) => ({
          id: r.id,
          label: rateLabel(r.material, r.purity),
          products: await this.countProductsInPurity(r.material, r.purity),
        })),
    );
    return rows.filter((r) => r.products > 0);
  }

  /** Adds a metal, purity or diamond quality that has no rate yet. Changing an existing rate goes through requestChange. */
  async create(data: CreateRateDto, userId: string) {
    const material = data.material.trim().toUpperCase();
    const purity = data.purity.trim().toUpperCase();
    await this.assertRateAllowed(material, purity, data.rate);
    const existing = await this.prisma.metalRate.findFirst({
      where: { is_active: true, material: { equals: material, mode: 'insensitive' }, purity: { equals: purity, mode: 'insensitive' } },
    });
    if (existing) throw new ConflictException(`${rateLabel(material, purity)} already has a rate. Change that rate instead.`);

    const created = await this.prisma.$transaction(async (tx) => {
      const rate = await tx.metalRate.create({ data: { ...data, material, purity, created_by: userId } });
      await tx.priceHistory.create({
        data: { rate_id: rate.id, old_rate: rate.rate, new_rate: rate.rate, reason: 'Initial rate setup', changed_by: userId },
      });
      await this.audit(tx, userId, 'RATE_CREATED', rate.id, { material, purity, rate: rate.rate });
      await this.productPrices.recordIn(tx);
      return rate;
    }, TRANSACTION);
    this.ratesChanged();
    return created;
  }

  /** Saves one rate from today's screen. A big change is not saved yet: it waits for approval. */
  async updateRate(id: string, dto: UpdateRateDto, changedBy: string) {
    const result = await this.requestChange({ changes: [{ rate_id: id, rate: dto.rate }], reason: dto.reason }, changedBy);
    return { ...(await this.findOne(id)), request: result };
  }

  /**
   * New rates for one or more metals, now or at a later time. Saved together and decided together.
   * A change above 3% waits for an Admin; a newer request for the same metal replaces one that still waits.
   */
  async requestChange(dto: RequestRateChangeDto, userId: string) {
    const plan = await this.planChange(dto);
    const now = new Date();
    const batchId = randomUUID();
    const status = plan.needs_approval ? ApprovalStatus.PENDING : ApprovalStatus.APPROVED;
    const isNow = plan.effective_from <= now;

    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const waiting = await tx.rateVersion.findMany({
        where: { status: ApprovalStatus.PENDING, rate_id: { in: plan.changes.map((c) => c.rate_id) } },
        select: { batch_id: true },
      });
      const replaced = [...new Set(waiting.map((v) => v.batch_id))];
      if (replaced.length > 0) {
        await tx.rateVersion.updateMany({
          where: { batch_id: { in: replaced }, status: ApprovalStatus.PENDING },
          data: { status: ApprovalStatus.REJECTED, decided_at: now, decision_note: 'Replaced by a newer request' },
        });
      }
      await tx.rateVersion.createMany({
        data: plan.changes.map((c) => ({
          batch_id: batchId,
          rate_id: c.rate_id,
          old_rate: c.old_rate,
          new_rate: c.new_rate,
          effective_from: plan.effective_from,
          status,
          needs_approval: plan.needs_approval,
          reason: dto.reason?.trim() || null,
          requested_by_id: userId,
        })),
      });
      await this.audit(tx, userId, 'RATE_CHANGE_REQUESTED', batchId, {
        needs_approval: plan.needs_approval,
        effective_from: plan.effective_from.toISOString(),
        changes: plan.changes.map((c) => ({ label: c.label, old: c.old_rate, new: c.new_rate, percent: c.percent })),
      }, dto.reason);
      if (!plan.needs_approval && isNow) await this.applyBatch(tx, batchId, now);
    }, TRANSACTION);

    if (!plan.needs_approval && isNow) this.ratesChanged();
    return {
      batch_id: batchId,
      status: plan.needs_approval ? 'PENDING' : isNow ? 'APPLIED' : 'SCHEDULED',
      needs_approval: plan.needs_approval,
      effective_from: plan.effective_from,
      changes: plan.changes,
    };
  }

  /** What new rates would do to the prices. Saves nothing. */
  async previewChange(dto: RequestRateChangeDto) {
    const plan = await this.planChange(dto);
    const [products, current, config] = await Promise.all([
      this.prisma.product.findMany({ where: ON_SALE, select: { id: true, sku: true, name: true, category_id: true, components: true } }),
      this.pricingEngine.loadRatesSnapshot(),
      this.pricingEngine.getBranchBillingConfig(null),
    ]);
    const next = {
      ...current,
      rates: current.rates.map((r) => {
        const change = plan.changes.find((c) => c.rate_id === r.id);
        if (!change) return r;
        return { ...r, rate: change.new_rate, ratePerBaseUnit: this.pricingEngine.normalizeRatePerBaseUnit(r.material, change.new_rate, r.unit).ratePerBaseUnit };
      }),
    };
    const changed: Array<{ sku: string; name: string; old_price: number; new_price: number }> = [];
    for (const p of products) {
      const before = await this.pricingEngine.computeProductBreakupFromData(p, current, config);
      const after = await this.pricingEngine.computeProductBreakupFromData(p, next, config);
      if (before.price !== after.price) changed.push({ sku: p.sku, name: p.name, old_price: before.price, new_price: after.price });
    }
    return {
      needs_approval: plan.needs_approval,
      effective_from: plan.effective_from,
      changes: plan.changes,
      products_on_sale: products.length,
      products_changed: changed.length,
      examples: changed.slice(0, 50),
    };
  }

  /** Requests waiting for approval or for their start time, then the latest decided ones. */
  async listVersions() {
    const include = {
      rate: { select: { material: true, purity: true, unit: true, rate: true } },
      requested_by: { select: { id: true, name: true } },
      decided_by: { select: { id: true, name: true } },
    } satisfies Prisma.RateVersionInclude;
    const [open, done] = await Promise.all([
      this.prisma.rateVersion.findMany({ where: { status: { in: [ApprovalStatus.PENDING, ApprovalStatus.APPROVED] } }, include, orderBy: { created_at: 'desc' } }),
      this.prisma.rateVersion.findMany({ where: { status: { in: [ApprovalStatus.APPLIED, ApprovalStatus.REJECTED] } }, include, orderBy: { created_at: 'desc' }, take: 100 }),
    ]);
    const batches = new Map<string, ReturnType<typeof toBatch>>();
    for (const v of [...open, ...done]) {
      const batch = batches.get(v.batch_id) ?? toBatch(v);
      batch.changes.push({
        label: rateLabel(v.rate.material, v.rate.purity),
        unit: v.rate.unit,
        old_rate: Number(v.old_rate),
        new_rate: Number(v.new_rate),
        current_rate: v.rate.rate,
      });
      batches.set(v.batch_id, batch);
    }
    return [...batches.values()];
  }

  async approveBatch(batchId: string, actor: { userId: string }, note?: string) {
    const now = new Date();
    const applied = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const versions = await this.pendingBatch(tx, batchId);
      if (versions[0].requested_by_id === actor.userId) {
        throw new ForbiddenException('You asked for this change, so another Admin must approve it.');
      }
      await tx.rateVersion.updateMany({
        where: { batch_id: batchId },
        data: { status: ApprovalStatus.APPROVED, decided_by_id: actor.userId, decided_at: now, decision_note: note?.trim() || null },
      });
      await this.audit(tx, actor.userId, 'RATE_CHANGE_APPROVED', batchId, { versions: versions.length }, note);
      if (versions[0].effective_from > now) return false;
      await this.applyBatch(tx, batchId, now);
      return true;
    }, TRANSACTION);
    if (applied) this.ratesChanged();
    return { batch_id: batchId, status: applied ? 'APPLIED' : 'SCHEDULED' };
  }

  /** Rejects a waiting request, or stops an approved one that has not started. The person who asked may withdraw it. */
  async rejectBatch(batchId: string, actor: { userId: string; role: string }, note?: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const versions = await tx.rateVersion.findMany({ where: { batch_id: batchId } });
      if (versions.length === 0) throw new NotFoundException('Rate request not found');
      if (versions[0].status !== ApprovalStatus.PENDING && versions[0].status !== ApprovalStatus.APPROVED) {
        throw new ConflictException('This request was already decided.');
      }
      if (!APPROVER_ROLES.includes(actor.role as Role) && versions[0].requested_by_id !== actor.userId) {
        throw new ForbiddenException('Only an Admin, or the person who asked, can reject this.');
      }
      await tx.rateVersion.updateMany({
        where: { batch_id: batchId },
        data: { status: ApprovalStatus.REJECTED, decided_by_id: actor.userId, decided_at: new Date(), decision_note: note?.trim() || null },
      });
      await this.audit(tx, actor.userId, 'RATE_CHANGE_REJECTED', batchId, { versions: versions.length }, note);
    }, TRANSACTION);
    return { batch_id: batchId, status: 'REJECTED' };
  }

  /** Starts approved rates whose time has come. Safe to call often and from more than one server. */
  async applyDue(now = new Date()): Promise<number> {
    const due = await this.prisma.rateVersion.findMany({
      where: { status: ApprovalStatus.APPROVED, effective_from: { lte: now } },
      orderBy: [{ effective_from: 'asc' }, { created_at: 'asc' }],
      select: { batch_id: true },
    });
    const batches = [...new Set(due.map((v) => v.batch_id))];
    for (const batchId of batches) {
      await this.prisma.$transaction(async (tx) => {
        await this.lock(tx);
        await this.applyBatch(tx, batchId, now);
      }, TRANSACTION);
    }
    if (batches.length > 0) this.ratesChanged();
    return batches.length;
  }

  /** New rate, rate history, audit and every product price in one transaction: all or none. */
  private async applyBatch(tx: Prisma.TransactionClient, batchId: string, now: Date) {
    const versions = await tx.rateVersion.findMany({ where: { batch_id: batchId, status: ApprovalStatus.APPROVED } });
    if (versions.length === 0) return; // another server was first
    for (const v of versions) {
      const current = await tx.metalRate.findUniqueOrThrow({ where: { id: v.rate_id } });
      const newRate = Number(v.new_rate);
      await tx.metalRate.update({ where: { id: v.rate_id }, data: { rate: newRate, effective_from: now } });
      await tx.priceHistory.create({
        data: { rate_id: v.rate_id, old_rate: current.rate, new_rate: newRate, reason: v.reason, changed_by: v.requested_by_id, effective_from: now },
      });
      await this.audit(tx, v.decided_by_id ?? v.requested_by_id, 'RATE_CHANGED', v.rate_id, { batch_id: batchId, old: current.rate, new: newRate }, v.reason);
    }
    await tx.rateVersion.updateMany({ where: { batch_id: batchId, status: ApprovalStatus.APPROVED }, data: { status: ApprovalStatus.APPLIED, applied_at: now } });
    await this.productPrices.recordIn(tx);
  }

  private async planChange(dto: RequestRateChangeDto) {
    const now = new Date();
    const start = dto.effective_from ? new Date(dto.effective_from) : now;
    const effectiveFrom = start > now ? start : now;
    if (effectiveFrom.getTime() - now.getTime() > MAX_AHEAD_MS) throw new BadRequestException('The start can be at most 90 days ahead.');

    const ids = dto.changes.map((c) => c.rate_id);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('The same rate is in the list twice.');
    const changes = [];
    for (const change of dto.changes) {
      const rate = await this.findOne(change.rate_id);
      if (!rate.is_active) throw new BadRequestException('This rate is no longer in use.');
      await this.assertRateAllowed(rate.material, rate.purity, change.rate);
      const base = await this.comparisonRate(rate.id, rate.rate, now);
      const percent = base > 0 ? Number((((change.rate - base) / base) * 100).toFixed(2)) : null;
      changes.push({
        rate_id: rate.id,
        label: rateLabel(rate.material, rate.purity),
        unit: rate.unit,
        old_rate: rate.rate,
        new_rate: change.rate,
        percent,
        // A first price (from 0) has nothing to be compared with
        needs_approval: base > 0 && Math.abs(change.rate - base) * 100 > RATE_APPROVAL_PERCENT * base,
      });
    }
    return { effective_from: effectiveFrom, changes, needs_approval: changes.some((c) => c.needs_approval) };
  }

  /**
   * The rate a change is measured from: the one in force 24 hours ago, so several small steps in one day
   * cannot add up to a big change without approval. An approved change starts the count again.
   */
  private async comparisonRate(rateId: string, current: number, now: Date): Promise<number> {
    const dayAgo = new Date(now.getTime() - DAY_MS);
    const approved = await this.prisma.rateVersion.findFirst({
      where: { rate_id: rateId, status: ApprovalStatus.APPLIED, decided_by_id: { not: null }, applied_at: { gt: dayAgo } },
      orderBy: { applied_at: 'desc' },
      select: { applied_at: true },
    });
    const first = await this.prisma.priceHistory.findFirst({
      where: { rate_id: rateId, created_at: { gt: approved?.applied_at ?? dayAgo }, effective_from: { gt: approved?.applied_at ?? dayAgo } },
      orderBy: { created_at: 'asc' },
      select: { old_rate: true },
    });
    return first && first.old_rate > 0 ? first.old_rate : current;
  }

  private async pendingBatch(tx: Prisma.TransactionClient, batchId: string) {
    const versions = await tx.rateVersion.findMany({ where: { batch_id: batchId } });
    if (versions.length === 0) throw new NotFoundException('Rate request not found');
    if (versions.some((v) => v.status !== ApprovalStatus.PENDING)) throw new ConflictException('This request was already decided.');
    return versions;
  }

  private lock(tx: Prisma.TransactionClient) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(${RATES_LOCK}::bigint)`;
  }

  private ratesChanged() {
    this.pricingEngine.invalidateCache();
    this.refreshWebsite();
  }

  private audit(tx: Prisma.TransactionClient, userId: string, action: string, recordId: string, values: Prisma.InputJsonObject, reason?: string | null) {
    return tx.auditLog.create({
      data: { user_id: userId, action, record_type: 'MetalRate', record_id: recordId, new_values: values, reason: reason?.trim() || null },
    });
  }

  /** Public list: the standard diamond rate is for staff only, and so are who changed what and why. */
  async findPublic() {
    const rates = await this.findAll();
    return rates
      .filter((r) => !(r.material.trim().toUpperCase() === 'DIAMOND' && r.purity.trim().toUpperCase() === STANDARD_DIAMOND))
      .map(({ created_by: _createdBy, history, ...r }) => ({
        ...r,
        history: history.map(({ changed_by: _changedBy, reason: _reason, ...h }) => h),
      }));
  }

  async findAll() {
    return this.prisma.metalRate.findMany({
      where: { is_active: true },
      orderBy: [{ material: 'asc' }, { purity: 'asc' }],
      include: {
        history: {
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });
  }

  async findOne(id: string) {
    const rate = await this.prisma.metalRate.findUnique({ where: { id } });
    if (!rate) {
      throw new NotFoundException(`Rate with ID ${id} not found`);
    }
    return rate;
  }

  async getHistory() {
    return this.prisma.priceHistory.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        rate: true,
        changer: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });
  }
}
