import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ApprovalStatus, DiscountBase, PricingRuleMethod, PricingRuleType, Prisma, Role, type PricingRule } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { CreatePricingRuleDto } from './dto/pricing-rule.dto';
import { PricingEngineService } from './pricing-engine.service';
import { ProductPriceHistoryService } from './product-price-history.service';

export interface Actor {
  userId: string;
  role: string;
}

export const APPROVER_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN];
const RULES_LOCK = 727002;

const INCLUDE = {
  product: { select: { id: true, sku: true, name: true } },
  category: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  requested_by: { select: { id: true, name: true } },
  decided_by: { select: { id: true, name: true } },
  stop_requested_by: { select: { id: true, name: true } },
} satisfies Prisma.PricingRuleInclude;

/** Making charge, discount and GST rules. One person asks, another one approves. */
@Injectable()
export class PricingRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    private readonly history: ProductPriceHistoryService,
  ) {}

  async list() {
    const rules = await this.prisma.pricingRule.findMany({ include: INCLUDE, orderBy: { created_at: 'desc' }, take: 500 });
    return rules.map((r) => this.view(r));
  }

  private view(rule: PricingRule) {
    const now = new Date();
    const state =
      rule.status !== ApprovalStatus.APPROVED
        ? rule.status
        : rule.ends_at && (rule.ends_at <= now || rule.ends_at <= rule.starts_at)
          ? 'ENDED'
          : rule.starts_at > now
            ? 'SCHEDULED'
            : 'ACTIVE';
    return { ...rule, value: Number(rule.value), state };
  }

  async request(dto: CreatePricingRuleDto, actor: Actor) {
    const clean = (v?: string) => v?.trim() || null;
    const sku = clean(dto.product_sku);
    const bySku = sku ? await this.prisma.product.findFirst({ where: { sku, is_deleted: false }, select: { id: true } }) : null;
    if (sku && !bySku) throw new BadRequestException(`No product has the SKU ${sku}.`);
    const scope = {
      product_id: bySku?.id ?? clean(dto.product_id),
      category_id: clean(dto.category_id),
      material: clean(dto.material)?.toUpperCase() ?? null,
      purity: clean(dto.purity)?.toUpperCase() ?? null,
      branch_id: clean(dto.branch_id),
    };
    const now = new Date();
    const startsAt = dto.starts_at ? new Date(Math.max(Date.parse(dto.starts_at), now.getTime())) : now;
    const endsAt = dto.ends_at ? new Date(dto.ends_at) : null;

    if (dto.method === PricingRuleMethod.PERCENT && dto.value > 100) throw new BadRequestException('A percentage cannot be above 100.');
    if (dto.type === PricingRuleType.GST && dto.method !== PricingRuleMethod.PERCENT) throw new BadRequestException('GST must be a percentage.');
    if (dto.type === PricingRuleType.DISCOUNT && dto.value === 0) throw new BadRequestException('Enter a discount above 0.');
    if (scope.purity && !scope.material) throw new BadRequestException('Choose the metal for this purity.');
    if (scope.product_id && (scope.category_id || scope.material)) {
      throw new BadRequestException('A rule for one product cannot also have a category or metal.');
    }
    if (endsAt && endsAt <= startsAt) throw new BadRequestException('The end must be after the start.');
    const [product, category, branch] = await Promise.all([
      scope.product_id ? this.prisma.product.findFirst({ where: { id: scope.product_id, is_deleted: false } }) : true,
      scope.category_id ? this.prisma.category.findUnique({ where: { id: scope.category_id } }) : true,
      scope.branch_id ? this.prisma.branch.findUnique({ where: { id: scope.branch_id } }) : true,
    ]);
    if (!product) throw new BadRequestException('This product was not found.');
    if (!category) throw new BadRequestException('This category was not found.');
    if (!branch) throw new BadRequestException('This branch was not found.');

    const rule = await this.prisma.$transaction(async (tx) => {
      const created = await tx.pricingRule.create({
        data: {
          type: dto.type,
          method: dto.method,
          value: dto.value,
          discount_on: dto.type === PricingRuleType.DISCOUNT ? (dto.discount_on ?? DiscountBase.TOTAL) : null,
          ...scope,
          starts_at: startsAt,
          ends_at: endsAt,
          reason: dto.reason.trim(),
          requested_by_id: actor.userId,
        },
        include: INCLUDE,
      });
      await this.audit(tx, actor, 'PRICING_RULE_REQUESTED', created, created.reason);
      return created;
    });
    return this.view(rule);
  }

  /** Approves a new rule, or the request to stop an active one. */
  async approve(id: string, actor: Actor, note?: string) {
    const rule = await this.change(async (tx) => {
      const current = await this.find(tx, id);
      const now = new Date();
      if (current.stop_requested_by_id) {
        this.assertOtherPerson(current.stop_requested_by_id, actor);
        // A rule that has not started yet simply never runs
        const ended = await tx.pricingRule.update({
          where: { id },
          data: {
            ends_at: current.starts_at > now ? current.starts_at : now,
            stop_requested_by_id: null,
            stop_reason: null,
            decision_note: note?.trim() || current.decision_note,
          },
          include: INCLUDE,
        });
        await this.audit(tx, actor, 'PRICING_RULE_STOPPED', ended, current.stop_reason, { stop_requested_by: current.stop_requested_by_id });
        return ended;
      }
      if (current.status !== ApprovalStatus.PENDING) throw new ConflictException('This rule was already decided.');
      this.assertOtherPerson(current.requested_by_id, actor);

      const startsAt = current.starts_at > now ? current.starts_at : now;
      if (current.ends_at && current.ends_at <= startsAt) {
        throw new BadRequestException('The end date of this rule has passed. Reject it and add a new one.');
      }
      const sameScope = await tx.pricingRule.findMany({
        where: {
          id: { not: id },
          status: ApprovalStatus.APPROVED,
          type: current.type,
          discount_on: current.discount_on,
          product_id: current.product_id,
          category_id: current.category_id,
          material: current.material,
          purity: current.purity,
          branch_id: current.branch_id,
          OR: [{ ends_at: null }, { ends_at: { gt: startsAt } }],
        },
      });
      if (current.ends_at) {
        // A rule with an end date runs on top of the permanent one, which comes back afterwards
        const clash = sameScope.find((r) => r.ends_at && r.starts_at < current.ends_at!);
        if (clash) throw new ConflictException('Another rule with an end date already covers these dates. Stop it first.');
      } else {
        const later = sameScope.find((r) => !r.ends_at && r.starts_at >= startsAt);
        if (later) throw new ConflictException('A rule for the same items is already planned to start later. Stop it first.');
        for (const old of sameScope.filter((r) => !r.ends_at)) {
          await tx.pricingRule.update({ where: { id: old.id }, data: { ends_at: startsAt, stop_requested_by_id: null, stop_reason: null } });
          await this.audit(tx, actor, 'PRICING_RULE_REPLACED', old, `Replaced by a new rule`, { replaced_by: id });
        }
      }
      const approved = await tx.pricingRule.update({
        where: { id },
        data: { status: ApprovalStatus.APPROVED, starts_at: startsAt, decided_by_id: actor.userId, decided_at: now, decision_note: note?.trim() || null },
        include: INCLUDE,
      });
      await this.audit(tx, actor, 'PRICING_RULE_APPROVED', approved, note);
      return approved;
    });
    return this.view(rule);
  }

  /** Rejects a new rule or a request to stop one. The person who asked may also withdraw it. */
  async reject(id: string, actor: Actor, note?: string) {
    const rule = await this.change(async (tx) => {
      const current = await this.find(tx, id);
      const asker = current.stop_requested_by_id ?? current.requested_by_id;
      if (!APPROVER_ROLES.includes(actor.role as Role) && asker !== actor.userId) {
        throw new ForbiddenException('Only an Admin, or the person who asked, can reject this.');
      }
      if (current.stop_requested_by_id) {
        const kept = await tx.pricingRule.update({ where: { id }, data: { stop_requested_by_id: null, stop_reason: null }, include: INCLUDE });
        await this.audit(tx, actor, 'PRICING_RULE_STOP_REJECTED', kept, note);
        return kept;
      }
      if (current.status !== ApprovalStatus.PENDING) throw new ConflictException('This rule was already decided.');
      const rejected = await tx.pricingRule.update({
        where: { id },
        data: { status: ApprovalStatus.REJECTED, decided_by_id: actor.userId, decided_at: new Date(), decision_note: note?.trim() || null },
        include: INCLUDE,
      });
      await this.audit(tx, actor, 'PRICING_RULE_REJECTED', rejected, note);
      return rejected;
    });
    return this.view(rule);
  }

  async requestStop(id: string, actor: Actor, reason: string) {
    const rule = await this.change(async (tx) => {
      const current = await this.find(tx, id);
      if (current.status !== ApprovalStatus.APPROVED || (current.ends_at && current.ends_at <= new Date())) {
        throw new ConflictException('Only an active or planned rule can be stopped.');
      }
      if (current.stop_requested_by_id) throw new ConflictException('A request to stop this rule is already waiting.');
      const asked = await tx.pricingRule.update({
        where: { id },
        data: { stop_requested_by_id: actor.userId, stop_reason: reason.trim() },
        include: INCLUDE,
      });
      await this.audit(tx, actor, 'PRICING_RULE_STOP_REQUESTED', asked, reason);
      return asked;
    });
    return this.view(rule);
  }

  /** Runs one change at a time and saves the new product prices with it. */
  private async change<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    const result = await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${RULES_LOCK}::bigint)`;
        const value = await work(tx);
        await this.history.recordIn(tx);
        return value;
      },
      { maxWait: 15_000, timeout: 60_000 },
    );
    this.pricing.invalidateCache();
    return result;
  }

  private async find(tx: Prisma.TransactionClient, id: string) {
    const rule = await tx.pricingRule.findUnique({ where: { id } });
    if (!rule) throw new NotFoundException('Pricing rule not found');
    return rule;
  }

  private assertOtherPerson(askedBy: string, actor: Actor) {
    if (askedBy === actor.userId) throw new ForbiddenException('You asked for this change, so another Admin must approve it.');
  }

  private audit(tx: Prisma.TransactionClient, actor: Actor, action: string, rule: PricingRule, reason?: string | null, extra: object = {}) {
    const { type, method, discount_on, product_id, category_id, material, purity, branch_id, starts_at, ends_at } = rule;
    return tx.auditLog.create({
      data: {
        user_id: actor.userId,
        action,
        record_type: 'PricingRule',
        record_id: rule.id,
        new_values: JSON.parse(
          JSON.stringify({ type, method, value: Number(rule.value), discount_on, product_id, category_id, material, purity, branch_id, starts_at, ends_at, ...extra }),
        ),
        reason: reason?.trim() || null,
      },
    });
  }
}
