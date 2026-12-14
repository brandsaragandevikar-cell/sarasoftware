import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  SelfEnrollDto,
  SalesOpenSchemeDto,
  CancelSchemeRequestDto,
  UpdateSchemeConfigDto,
} from './dto/create-scheme.dto';
import { SchemeOpeningSource, SchemeStatus, SchemeScheduleRule, Role, Status, RegistrationSource } from '@prisma/client';
import { buildSchemeReceiptPdf, buildSchemeStatementPdf } from './pdf-statement.util';
import { buildInstallmentSchedule } from './passbook-schedule.util';
import {
  benefitCreditDate as paymentDateBenefitDate,
  installmentMonthStart,
  installmentWindow,
  PAYMENT_WINDOW_EXTRA_DAYS,
} from './payment-date-schedule.util';
import {
  createReceiptSignature,
  createStatementSignature,
  verifyReceiptSignature,
  verifyStatementSignature,
} from './receipt-link.util';
import {
  getPhoneLookupVariants,
  INVALID_MOBILE_MESSAGE,
  isValidIndianMobile,
  normalizePhone,
} from '../common/utils/phone.util';
import { getAuthorizedBranchIds, resolveAuthorizedBranchId } from '../common/utils/branch-access.util';
import { goldRatePer10Gm } from '../common/utils/metal-rate.util';

@Injectable()
export class SchemesService {
  constructor(private prisma: PrismaService) {}

  private async generateSchemeNumber(branchCode: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `SSS-${branchCode.toUpperCase()}-${year}-`;

    const count = await this.prisma.scheme.count({
      where: {
        scheme_number: { startsWith: prefix },
      },
    });

    const sequence = String(count + 1).padStart(5, '0');
    return `${prefix}${sequence}`;
  }

  /**
   * Customer pays 10th installment in month M -> maturity_date = last day of month M.
   * Bonus (80% of 1st installment) is credited on the 1st day of month M+1.
   */
  public calculateMonthEndMaturity(tenthPaidAt: Date): {
    maturityDate: Date;
    bonusCreditDate: Date;
  } {
    const y = tenthPaidAt.getFullYear();
    const m = tenthPaidAt.getMonth();
    const maturityDate = new Date(y, m + 1, 0, 23, 59, 59, 999);
    const bonusCreditDate = new Date(y, m + 1, 1, 0, 0, 0, 0);
    return { maturityDate, bonusCreditDate };
  }

  /**
   * Estimated final maturity date from first payment (month of 10th installment = startMonth + 9, last day of that month).
   */
  public calculateEstimatedMaturityDate(startDate: Date): Date {
    const y = startDate.getFullYear();
    const m = startDate.getMonth();
    // 10 installments: M0..M9 -> 10th month is m + 9, last day of that month
    return new Date(y, m + 10, 0, 23, 59, 59, 999);
  }

  /**
   * Computes next due date (10th of next month after last payment, or 10th of current month if pre-activation).
   */
  public computeNextDueDate(paidCount: number, lastPaidAt: Date | null): Date | null {
    if (paidCount >= 10) return null;
    const base = lastPaidAt || new Date();
    const y = base.getFullYear();
    const m = paidCount === 0 ? base.getMonth() : base.getMonth() + 1;
    return new Date(y, m, 10, 23, 59, 59, 999);
  }

  private getAllowedAmountsList(min: number, max: number, step: number): number[] {
    const amounts: number[] = [];
    for (let amt = min; amt <= max; amt += step) {
      amounts.push(amt);
    }
    return amounts;
  }

  private validateInstallmentAmount(
    amount: number,
    schemeType: { min_installment: number; max_installment: number; installment_step: number },
  ) {
    const min = schemeType.min_installment || 1000;
    const max = schemeType.max_installment || 20000;
    const step = schemeType.installment_step || 1000;

    if (!amount || amount < min || amount > max || amount % step !== 0) {
      throw new BadRequestException(
        `Monthly installment must be between ₹${min.toLocaleString('en-IN')} and ₹${max.toLocaleString('en-IN')} in multiples of ₹${step.toLocaleString('en-IN')}`,
      );
    }
  }

  /**
   * Public scheme config endpoint for predefined amounts & terms.
   */
  async getSchemeConfig(code = 'SUVARNA_SAMRUDDHI') {
    const schemeType = await this.prisma.schemeType.findUnique({ where: { code } });
    if (!schemeType) {
      throw new NotFoundException(`Scheme type ${code} not found`);
    }
    const min = schemeType.min_installment || 1000;
    const max = schemeType.max_installment || 20000;
    const step = schemeType.installment_step || 1000;

    return {
      success: true,
      data: {
        id: schemeType.id,
        code: schemeType.code,
        name: schemeType.name,
        description: schemeType.description,
        durationMonths: schemeType.duration_months,
        minInstallment: min,
        maxInstallment: max,
        installmentStep: step,
        allowedAmounts: this.getAllowedAmountsList(min, max, step),
        maturityBonusPercentage: schemeType.maturity_bonus_percentage,
        metalPurity: schemeType.metal_purity,
        dueDayStart: schemeType.due_day_start,
        dueDayEnd: schemeType.due_day_end,
        graceDayEnd: schemeType.grace_day_end,
        termsVersion: schemeType.terms_version,
        termsText: schemeType.terms_text,
        cancellationPolicy: schemeType.cancellation_policy,
      },
    };
  }

  /**
   * Admin updates scheme configuration without altering existing enrolled schemes.
   */
  async updateSchemeConfig(adminUserId: string, code: string, dto: UpdateSchemeConfigDto) {
    const existing = await this.prisma.schemeType.findUnique({ where: { code } });
    if (!existing) {
      throw new NotFoundException(`Scheme type ${code} not found`);
    }

    const updated = await this.prisma.schemeType.update({
      where: { code },
      data: {
        ...(dto.min_installment !== undefined && { min_installment: dto.min_installment }),
        ...(dto.max_installment !== undefined && { max_installment: dto.max_installment }),
        ...(dto.installment_step !== undefined && { installment_step: dto.installment_step }),
        ...(dto.maturity_bonus_percentage !== undefined && {
          maturity_bonus_percentage: dto.maturity_bonus_percentage,
        }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.terms_version !== undefined && { terms_version: dto.terms_version }),
        ...(dto.terms_text !== undefined && { terms_text: dto.terms_text }),
        ...(dto.cancellation_policy !== undefined && { cancellation_policy: dto.cancellation_policy }),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        user_id: adminUserId,
        action: 'SCHEME_CONFIG_UPDATED',
        record_type: 'SchemeType',
        record_id: updated.id,
        old_values: {
          min_installment: existing.min_installment,
          max_installment: existing.max_installment,
          terms_version: existing.terms_version,
        },
        new_values: {
          min_installment: updated.min_installment,
          max_installment: updated.max_installment,
          terms_version: updated.terms_version,
        },
        reason: 'Admin updated Gold SIP configuration',
      },
    });

    return this.getSchemeConfig(code);
  }

  /**
   * Evaluates and applies time-based lifecycle transitions for a scheme:
   * - Missed past 15th grace deadline (for active schemes with >=1 payment) -> auto CANCELLED (principal refund only)
   * - COMPLETED past last day of 10th-payment month -> MATURED
   * - MATURED past 1st of next month -> bonus_credited_at & bonus_credited_amount recorded
   */
  public async syncSchemeLifecycle(schemeId: string) {
    const scheme = await this.prisma.scheme.findUnique({
      where: { id: schemeId },
      include: { scheme_type: true },
    });
    if (!scheme) return null;

    const now = new Date();
    const updateData: any = {};
    let auditAction: string | null = null;
    let auditReason: string | null = null;

    // 1. Overdue auto-cancellation past 15th grace date
    if (
      scheme.schedule_rule !== SchemeScheduleRule.PAYMENT_DATE &&
      scheme.status === SchemeStatus.ACTIVE &&
      scheme.total_installments_paid >= 1 &&
      scheme.total_installments_paid < (scheme.scheme_type.duration_months || 10) &&
      scheme.next_due_date
    ) {
      const due = new Date(scheme.next_due_date);
      const graceEnd = new Date(
        due.getFullYear(),
        due.getMonth(),
        scheme.scheme_type.grace_day_end || 15,
        23,
        59,
        59,
        999,
      );
      if (now > graceEnd) {
        updateData.status = SchemeStatus.CANCELLED;
        updateData.cancelled_at = now;
        updateData.cancellation_reason =
          'Auto-cancelled: monthly installment missed past the 15th grace deadline (principal refund only)';
        updateData.refund_eligible_amount = scheme.total_amount_paid;
        auditAction = 'SCHEME_AUTO_CANCELLED_OVERDUE';
        auditReason = updateData.cancellation_reason;
      }
    }

    // 2a. PAYMENT_DATE: matures on the stored maturity date; benefit on the scheme date in month 11 (not before maturity)
    if (
      scheme.schedule_rule === SchemeScheduleRule.PAYMENT_DATE &&
      (scheme.status === SchemeStatus.COMPLETED || scheme.status === SchemeStatus.MATURED)
    ) {
      const totalTenure = scheme.scheme_type.duration_months || 10;
      const maturityDate = scheme.maturity_date ? new Date(scheme.maturity_date) : now;
      const anchor = scheme.start_date ? new Date(scheme.start_date) : maturityDate;
      const bonusCreditDate = paymentDateBenefitDate(anchor, totalTenure, maturityDate);

      if (scheme.status === SchemeStatus.COMPLETED && now >= maturityDate) {
        updateData.status = SchemeStatus.MATURED;
        updateData.matured_at = maturityDate;
        auditAction = 'SCHEME_MATURED';
        auditReason = 'Scheme matured the day after the last installment window';
      }
      if (!scheme.bonus_credited_at && now >= bonusCreditDate) {
        const bonusPct = scheme.scheme_type.maturity_bonus_percentage || 80;
        const bonusAmt = Math.round((scheme.monthly_installment * bonusPct) / 100);
        updateData.status = SchemeStatus.MATURED;
        updateData.matured_at = scheme.matured_at || maturityDate;
        updateData.bonus_credited_at = bonusCreditDate;
        updateData.bonus_credited_amount = bonusAmt;
        auditAction = 'SCHEME_BONUS_CREDITED';
        auditReason = `${bonusPct}% showroom-paid benefit (₹${bonusAmt}) credited in month ${totalTenure + 1}`;
      }
    }

    // 2. Completed -> Matured (on last day of 10th-payment month) & Bonus Credit (on 1st of next month)
    if (
      scheme.schedule_rule !== SchemeScheduleRule.PAYMENT_DATE &&
      (scheme.status === SchemeStatus.COMPLETED || scheme.status === SchemeStatus.MATURED)
    ) {
      const baseCompletionDate = scheme.completed_at || scheme.updated_at || now;
      const { maturityDate, bonusCreditDate } = this.calculateMonthEndMaturity(new Date(baseCompletionDate));

      if (scheme.status === SchemeStatus.COMPLETED && now >= maturityDate) {
        updateData.status = SchemeStatus.MATURED;
        updateData.matured_at = maturityDate;
        auditAction = 'SCHEME_MATURED_MONTH_END';
        auditReason = 'Scheme status transitioned to MATURED at month end';
      }

      if (!scheme.bonus_credited_at && now >= bonusCreditDate) {
        const bonusPct = scheme.scheme_type.maturity_bonus_percentage || 80;
        const bonusAmt = Math.round((scheme.monthly_installment * bonusPct) / 100);
        updateData.status = SchemeStatus.MATURED;
        updateData.matured_at = scheme.matured_at || maturityDate;
        updateData.bonus_credited_at = bonusCreditDate;
        updateData.bonus_credited_amount = bonusAmt;
        auditAction = 'SCHEME_BONUS_CREDITED';
        auditReason = `80% showroom-paid benefit (₹${bonusAmt}) credited on 1st of month`;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return scheme;
    }

    const updated = await this.prisma.scheme.update({
      where: { id: scheme.id },
      data: updateData,
    });

    if (auditAction) {
      await this.prisma.auditLog.create({
        data: {
          action: auditAction,
          record_type: 'Scheme',
          record_id: scheme.id,
          old_values: { status: scheme.status },
          new_values: updateData,
          reason: auditReason,
        },
      });
    }

    return updated;
  }

  async syncAllActiveLifecycles() {
    const candidates = await this.prisma.scheme.findMany({
      where: {
        status: { in: [SchemeStatus.ACTIVE, SchemeStatus.COMPLETED, SchemeStatus.MATURED] },
      },
      select: { id: true },
    });

    for (const c of candidates) {
      await this.syncSchemeLifecycle(c.id);
    }

    return {
      success: true,
      processed: candidates.length,
    };
  }

  /**
   * 1. Customer Self Enrollment (starts as PAYMENT_PENDING until 1st payment succeeds & locks amount)
   */
  async selfEnroll(customerId: string, dto: SelfEnrollDto) {
    if (!dto.terms_accepted) {
      throw new BadRequestException('Please accept the scheme terms and cancellation policy to enroll');
    }

    const branch = await this.prisma.branch.findUnique({
      where: { id: dto.branch_id },
    });
    if (!branch || branch.status !== Status.ACTIVE || !branch.show_on_website) {
      throw new BadRequestException('Selected branch is invalid or inactive');
    }

    const schemeTypeCode = dto.scheme_type_code || 'SUVARNA_SAMRUDDHI';
    const schemeType = await this.prisma.schemeType.findUnique({
      where: { code: schemeTypeCode },
    });
    if (!schemeType) {
      throw new BadRequestException(`Scheme type ${schemeTypeCode} not found`);
    }

    this.validateInstallmentAmount(dto.monthly_installment, schemeType);

    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new NotFoundException('Customer profile not found');
    }

    const schemeNumber = await this.generateSchemeNumber(branch.code);
    const now = new Date();

    const scheme = await this.prisma.scheme.create({
      data: {
        scheme_number: schemeNumber,
        customer_id: customerId,
        branch_id: branch.id,
        scheme_type_id: schemeType.id,
        monthly_installment: dto.monthly_installment,
        is_amount_locked: false,
        opening_source: SchemeOpeningSource.SELF_ENROLLMENT,
        opened_by_employee_id: null,
        opened_by_role: null,
        status: SchemeStatus.PAYMENT_PENDING,
        terms_accepted_at: now,
        terms_version: schemeType.terms_version || 'v1.0',
        schedule_rule: SchemeScheduleRule.PAYMENT_DATE,
        next_due_date: this.computeNextDueDate(0, null),
      },
      include: {
        branch: { select: { id: true, name: true, code: true, city: true } },
        scheme_type: true,
      },
    });

    return {
      success: true,
      message: 'Gold SIP initiated. Complete your 1st installment to activate and lock your plan.',
      data: this.formatSchemeResponse(scheme),
    };
  }

  /**
   * Customer can change selected predefined amount BEFORE 1st installment succeeds.
   */
  async updatePreActivationAmount(schemeId: string, customerId: string, newAmount: number) {
    const scheme = await this.prisma.scheme.findUnique({
      where: { id: schemeId },
      include: {
        scheme_type: true,
        branch: { select: { id: true, name: true, code: true, city: true } },
      },
    });
    if (!scheme) {
      throw new NotFoundException('Scheme not found');
    }
    if (scheme.customer_id !== customerId) {
      throw new ForbiddenException('Access denied');
    }
    if (scheme.is_amount_locked || scheme.total_installments_paid > 0) {
      throw new BadRequestException(
        'Monthly installment amount is locked after the first successful payment and cannot be edited',
      );
    }

    this.validateInstallmentAmount(newAmount, scheme.scheme_type);

    const updated = await this.prisma.scheme.update({
      where: { id: scheme.id },
      data: { monthly_installment: newAmount },
      include: {
        scheme_type: true,
        branch: { select: { id: true, name: true, code: true, city: true } },
      },
    });

    return {
      success: true,
      message: `Monthly installment updated to ₹${newAmount.toLocaleString('en-IN')}`,
      data: this.formatSchemeResponse(updated),
    };
  }

  /**
   * Customer submits Cancel / Stop Scheme request -> CANCELLATION_REQUESTED (awaiting Admin approval).
   */
  async requestCancellation(schemeId: string, customerId: string, dto: CancelSchemeRequestDto) {
    if (!dto.acknowledged) {
      throw new BadRequestException('Please acknowledge the cancellation terms before submitting');
    }

    const scheme = await this.prisma.scheme.findUnique({
      where: { id: schemeId },
      include: { scheme_type: true, branch: true },
    });
    if (!scheme) {
      throw new NotFoundException('Scheme not found');
    }
    if (scheme.customer_id !== customerId) {
      throw new ForbiddenException('Access denied');
    }
    if (scheme.status !== SchemeStatus.ACTIVE && scheme.status !== SchemeStatus.PAYMENT_PENDING) {
      throw new BadRequestException(`Cannot request cancellation when status is ${scheme.status}`);
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const s = await tx.scheme.update({
        where: { id: scheme.id },
        data: {
          status: SchemeStatus.CANCELLATION_REQUESTED,
          cancellation_requested_at: now,
          cancellation_acknowledged_at: now,
          cancellation_reason: dto.reason || 'Customer requested discontinuation',
          refund_eligible_amount: scheme.total_amount_paid,
        },
        include: {
          branch: { select: { id: true, name: true, code: true, city: true } },
          scheme_type: true,
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: null,
          action: 'SCHEME_CANCELLATION_REQUESTED',
          record_type: 'Scheme',
          record_id: scheme.id,
          old_values: { status: scheme.status },
          new_values: {
            status: SchemeStatus.CANCELLATION_REQUESTED,
            refund_eligible_amount: scheme.total_amount_paid,
            acknowledged_at: now,
          },
          reason: dto.reason || 'Customer requested Gold SIP cancellation',
        },
      });

      return s;
    });

    return {
      success: true,
      message:
        'Cancellation request submitted for Admin approval. Once approved, your paid principal (without gold weight or 80% benefit) will be refunded with zero deductions.',
      data: this.formatSchemeResponse(updated),
    };
  }

  /**
   * Admin approves cancellation -> CANCELLED, principal refund only (no deductions, no gold weight, no 80% bonus).
   */
  async approveCancellation(schemeId: string, adminUserId: string, reason?: string) {
    const scheme = await this.prisma.scheme.findUnique({
      where: { id: schemeId },
      include: { scheme_type: true, branch: true, customer: true },
    });
    if (!scheme) {
      throw new NotFoundException('Scheme not found');
    }
    if (
      scheme.status !== SchemeStatus.CANCELLATION_REQUESTED &&
      scheme.status !== SchemeStatus.ACTIVE &&
      scheme.status !== SchemeStatus.PAYMENT_PENDING
    ) {
      throw new BadRequestException(`Scheme cannot be cancelled from status ${scheme.status}`);
    }

    const now = new Date();
    const refundAmount = scheme.total_amount_paid;

    const updated = await this.prisma.$transaction(async (tx) => {
      const s = await tx.scheme.update({
        where: { id: scheme.id },
        data: {
          status: SchemeStatus.CANCELLED,
          cancelled_at: now,
          refund_eligible_amount: refundAmount,
          cancellation_reason:
            reason || scheme.cancellation_reason || 'Cancellation approved by Admin (principal refund only)',
        },
        include: {
          branch: { select: { id: true, name: true, code: true, city: true } },
          scheme_type: true,
          customer: { select: { id: true, full_name: true, phone: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: adminUserId,
          action: 'SCHEME_CANCELLATION_APPROVED',
          record_type: 'Scheme',
          record_id: scheme.id,
          old_values: { status: scheme.status },
          new_values: {
            status: SchemeStatus.CANCELLED,
            refund_eligible_amount: refundAmount,
            cancelled_at: now,
          },
          reason: reason || 'Admin approved Gold SIP cancellation',
        },
      });

      return s;
    });

    return {
      success: true,
      message: `Scheme cancelled. Principal refund eligible: ₹${refundAmount.toLocaleString('en-IN')} (0% deductions).`,
      data: this.formatSchemeResponse(updated),
    };
  }

  /**
   * 2. Sales Executive opens scheme for customer (enforces assigned branch for non-admin staff)
   */
  async salesOpenScheme(
    actorOrId: string | { userId: string; role: string },
    dto: SalesOpenSchemeDto,
  ) {
    const actor =
      typeof actorOrId === 'string'
        ? { userId: actorOrId, role: Role.SUPER_ADMIN }
        : actorOrId;

    const authorizedBranchId = await resolveAuthorizedBranchId(this.prisma, actor, dto.branch_id);
    const branch = await this.prisma.branch.findUnique({
      where: { id: authorizedBranchId },
    });
    if (!branch || branch.status !== Status.ACTIVE) {
      throw new BadRequestException('Selected branch is invalid or inactive');
    }

    const employee = await this.prisma.user.findUnique({
      where: { id: actor.userId },
    });
    if (!employee) {
      throw new NotFoundException('Sales Executive user account not found');
    }

    const schemeTypeCode = dto.scheme_type_code || 'SUVARNA_SAMRUDDHI';
    const schemeType = await this.prisma.schemeType.findUnique({
      where: { code: schemeTypeCode },
    });
    if (!schemeType) {
      throw new BadRequestException(`Scheme type ${schemeTypeCode} not found`);
    }

    this.validateInstallmentAmount(dto.monthly_installment, schemeType);

    let customerId = dto.customer_id;

    if (!customerId) {
      if (!dto.customer_phone) {
        throw new BadRequestException('Customer mobile number or Customer ID is required');
      }
      if (!isValidIndianMobile(dto.customer_phone)) {
        throw new BadRequestException(INVALID_MOBILE_MESSAGE);
      }
      const variants = getPhoneLookupVariants(dto.customer_phone);
      const formattedPhone = normalizePhone(dto.customer_phone);

      let customer = await this.prisma.customer.findFirst({
        where: { OR: variants.map((phone) => ({ phone })) },
      });

      if (!customer) {
        customer = await this.prisma.customer.create({
          data: {
            phone: formattedPhone,
            full_name: dto.customer_name?.trim() || 'Walk-in Patron',
            preferred_branch_id: branch.id,
            registration_source: RegistrationSource.STAFF_ASSISTED,
            created_by_employee_id: employee.id,
            membership_tier: 'SARA Privilege Member',
            status: Status.ACTIVE,
          },
        });
      } else if (dto.customer_name?.trim() && (!customer.full_name || customer.full_name === 'SARA Royal Patron' || customer.full_name === 'Walk-in Patron')) {
        customer = await this.prisma.customer.update({
          where: { id: customer.id },
          data: { full_name: dto.customer_name.trim() },
        });
      }
      customerId = customer.id;
    }

    const schemeNumber = await this.generateSchemeNumber(branch.code);

    const scheme = await this.prisma.scheme.create({
      data: {
        scheme_number: schemeNumber,
        customer_id: customerId,
        branch_id: branch.id,
        scheme_type_id: schemeType.id,
        monthly_installment: dto.monthly_installment,
        is_amount_locked: false,
        opening_source: SchemeOpeningSource.SALES_EXECUTIVE,
        opened_by_employee_id: employee.id,
        opened_by_role: employee.role,
        status: SchemeStatus.PAYMENT_PENDING,
        terms_accepted_at: new Date(),
        terms_version: schemeType.terms_version || 'v1.0',
        schedule_rule: SchemeScheduleRule.PAYMENT_DATE,
        next_due_date: this.computeNextDueDate(0, null),
      },
      include: {
        branch: { select: { id: true, name: true, code: true, city: true } },
        scheme_type: true,
        opened_by_employee: { select: { id: true, name: true, employee_code: true } },
        customer: { select: { id: true, full_name: true, phone: true } },
      },
    });

    return {
      success: true,
      message: `Scheme opened successfully for ${scheme.customer?.full_name || 'customer'}`,
      data: this.formatSchemeResponse(scheme),
    };
  }

  /**
   * 3. Customer views all their SIPs (supports multiple SIPs cleanly)
   */
  async getCustomerSchemes(customerId: string) {
    const existing = await this.prisma.scheme.findMany({
      where: { customer_id: customerId },
      select: { id: true },
    });

    for (const s of existing) {
      await this.syncSchemeLifecycle(s.id);
    }

    const schemes = await this.prisma.scheme.findMany({
      where: { customer_id: customerId },
      include: {
        branch: { select: { id: true, name: true, code: true, city: true } },
        scheme_type: true,
        opened_by_employee: { select: { id: true, name: true, employee_code: true } },
        payments: {
          orderBy: { installment_number: 'asc' },
          select: {
            id: true,
            receipt_number: true,
            installment_number: true,
            amount: true,
            gold_rate_per_gm: true,
            gold_weight_credited_gm: true,
            paid_at: true,
            payment_mode: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    return {
      success: true,
      data: schemes.map((s) => this.formatSchemeResponse(s)),
    };
  }

  /**
   * 4. Get Scheme Statement / Passbook with all 10 installments, attempts, and maturity/cancellation rules
   */
  async getSchemeStatement(schemeId: string, requestUserId?: string, userRole?: string) {
    await this.syncSchemeLifecycle(schemeId);

    const scheme = await this.prisma.scheme.findUnique({
      where: { id: schemeId },
      include: {
        customer: true,
        branch: true,
        scheme_type: true,
        opened_by_employee: { select: { id: true, name: true, employee_code: true } },
        payments: {
          orderBy: { installment_number: 'asc' },
          include: {
            recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
          },
        },
        paymentAttempts: {
          orderBy: { created_at: 'desc' },
        },
      },
    });

    if (!scheme) {
      throw new NotFoundException(`Scheme with ID ${schemeId} not found`);
    }

    if (userRole === Role.CUSTOMER && requestUserId && scheme.customer_id !== requestUserId) {
      throw new ForbiddenException('Access denied to other customer schemes');
    }

    // Live Rates store the 22K rate per 10 grams (unit '10GM')
    const latest22kRate = await this.prisma.metalRate.findFirst({
      where: { material: 'GOLD', purity: '22K', is_active: true },
      orderBy: { effective_from: 'desc' },
    });
    const currentGoldRatePer10Gm = latest22kRate ? goldRatePer10Gm(latest22kRate.rate, latest22kRate.unit) : 71000;
    const currentGoldRatePerGm = Number((currentGoldRatePer10Gm / 10).toFixed(2));

    const isCancelled = scheme.status === SchemeStatus.CANCELLED || scheme.status === SchemeStatus.CANCELLATION_REQUESTED;
    const effectiveGoldWeight = isCancelled ? 0 : Number(scheme.total_gold_weight_gm.toFixed(3));
    const currentMarketValue = isCancelled ? 0 : Math.round(effectiveGoldWeight * currentGoldRatePerGm);

    const bonusPct = scheme.scheme_type.maturity_bonus_percentage || 80;
    const maturityBonusAmount = isCancelled ? 0 : Math.round((scheme.monthly_installment * bonusPct) / 100);
    const totalBenefitValue = currentMarketValue + maturityBonusAmount;

    const totalTenure = scheme.scheme_type.duration_months || 10;
    const installments = [];

    const paymentsMap = new Map();
    scheme.payments
      .filter((p) => p.payment_status === 'SUCCESSFUL')
      .forEach((p) => paymentsMap.set(p.installment_number, p));

    // Due-date schedule (1st-10th of each month, grace to 15th) and 11th-month benefit date
    const schedule = buildInstallmentSchedule({
      scheduleRule: scheme.schedule_rule,
      maturityDate: scheme.maturity_date,
      totalInstallments: totalTenure,
      dueDayStart: scheme.scheme_type.due_day_start || 1,
      dueDayEnd: scheme.scheme_type.due_day_end || 10,
      graceDayEnd: scheme.scheme_type.grace_day_end || 15,
      firstPaidAt: paymentsMap.get(1)?.paid_at ?? null,
      nextDueDate: scheme.next_due_date,
      startDate: scheme.start_date,
      paidInstallments: new Set<number>(paymentsMap.keys()),
      isCancelled,
      now: new Date(),
    });

    for (let i = 1; i <= totalTenure; i++) {
      const payment = paymentsMap.get(i);
      const due = schedule.entries[i - 1];
      const dueInfo = {
        windowStartDate: due.windowStartDate,
        dueDate: due.dueDate,
        graceEndDate: due.graceEndDate,
        displayStatus: due.displayStatus,
      };
      if (payment) {
        installments.push({
          ...dueInfo,
          installmentNumber: i,
          status: 'PAID',
          amount: payment.amount,
          paidAt: payment.paid_at,
          goldRatePerGm: payment.gold_rate_per_gm,
          goldRatePer10Gm: Number((payment.gold_rate_per_gm * 10).toFixed(2)),
          goldWeightGm: Number(payment.gold_weight_credited_gm.toFixed(3)),
          receiptNumber: payment.receipt_number,
          paymentMode: payment.payment_mode,
          cashierName: payment.recorded_by_employee?.name || 'Online (Razorpay)',
          transactionRef: payment.transaction_reference || payment.gateway_payment_id,
        });
      } else {
        installments.push({
          ...dueInfo,
          installmentNumber: i,
          status: isCancelled ? 'CANCELLED' : 'PENDING',
          amount: scheme.monthly_installment,
          paidAt: null,
          goldRatePerGm: null,
          goldRatePer10Gm: null,
          goldWeightGm: 0,
          receiptNumber: null,
          paymentMode: null,
          cashierName: null,
          transactionRef: null,
        });
      }
    }

    const totalPayableAmount = scheme.monthly_installment * totalTenure;
    const remainingAmount = Math.max(0, totalPayableAmount - scheme.total_amount_paid);
    const progressPercent = Math.min(100, Math.round((scheme.total_installments_paid / totalTenure) * 100));

    // Payment window & reminder calculation (1st to 10th, grace to 15th)
    const now = new Date();
    const upcomingPayment = this.buildUpcomingPaymentInfo(scheme, totalTenure, now);

    return {
      success: true,
      data: {
        scheme: this.formatSchemeResponse(scheme),
        customer: {
          id: scheme.customer.id,
          name: scheme.customer.full_name || 'SARA Royal Patron',
          phone: scheme.customer.phone,
          membershipTier: scheme.customer.membership_tier,
        },
        passbook: {
          totalInstallments: totalTenure,
          installmentsPaid: scheme.total_installments_paid,
          installmentsRemaining: totalTenure - scheme.total_installments_paid,
          progressPercent,
          totalPayableAmount,
          totalAmountPaid: scheme.total_amount_paid,
          remainingAmount,
          totalGoldAccumulatedGm: effectiveGoldWeight,
          rawGoldWeightGm: Number(scheme.total_gold_weight_gm.toFixed(3)),
          currentGoldRate22KPerGm: currentGoldRatePerGm,
          currentGoldRatePer10Gm: currentGoldRatePer10Gm,
          currentGoldMarketValueINR: currentMarketValue,
          additionalMaturityBenefit80PctINR: maturityBonusAmount,
          totalEstimatedMaturityValueINR: totalBenefitValue,
          isCompleted: scheme.total_installments_paid >= totalTenure,
          isMatured: scheme.status === SchemeStatus.MATURED,
          isBonusCredited: !!scheme.bonus_credited_at,
          bonusCreditedAt: scheme.bonus_credited_at,
          bonusCreditedAmount: scheme.bonus_credited_amount,
          isCancelled,
          refundEligibleAmountINR: isCancelled ? scheme.refund_eligible_amount ?? scheme.total_amount_paid : 0,
          startDate: scheme.start_date,
          nextDueDate: scheme.next_due_date,
          maturityDate: scheme.maturity_date,
          upcomingPayment,
          installments,
          // Row 11 of the passbook: showroom-paid maturity benefit
          maturityBenefit: {
            installmentNumber: totalTenure + 1,
            percentage: bonusPct,
            amount: scheme.bonus_credited_amount ?? maturityBonusAmount,
            creditDate: scheme.bonus_credited_at ?? schedule.benefitCreditDate,
            status: scheme.bonus_credited_at ? 'CREDITED' : isCancelled ? 'FORFEITED' : 'EXPECTED',
          },
          paymentAttempts: scheme.paymentAttempts.map((a) => ({
            id: a.id,
            installmentNumber: a.installment_number,
            amount: a.amount,
            paymentMode: a.payment_mode,
            gatewayOrderId: a.gateway_order_id,
            gatewayPaymentId: a.gateway_payment_id,
            status: a.status,
            failureReason: a.failure_reason,
            createdAt: a.created_at,
          })),
        },
      },
    };
  }

  private buildUpcomingPaymentInfo(scheme: any, totalTenure: number, now: Date) {
    if (
      scheme.total_installments_paid >= totalTenure ||
      scheme.status === SchemeStatus.CANCELLED ||
      scheme.status === SchemeStatus.CANCELLATION_REQUESTED ||
      scheme.status === SchemeStatus.COMPLETED ||
      scheme.status === SchemeStatus.MATURED
    ) {
      return null;
    }

    const nextInstallmentNumber = scheme.total_installments_paid + 1;

    if (scheme.schedule_rule === SchemeScheduleRule.PAYMENT_DATE) {
      // First installment: any time. Later ones: payable from the 1st of their month; due date + 5 days on time;
      // late payment still allowed.
      if (nextInstallmentNumber === 1 || !scheme.start_date) {
        return {
          installmentNumber: nextInstallmentNumber,
          amount: scheme.monthly_installment,
          windowStartDate: now,
          dueDate: now,
          graceEndDate: now,
          isDueNow: true,
          isInGracePeriod: false,
          isReminderDay10: false,
          isLate: false,
          opensAt: null,
          reminderMessage: null,
        };
      }
      const anchor = new Date(scheme.start_date);
      const { windowStart, windowEnd } = installmentWindow(anchor, nextInstallmentNumber);
      const payableFrom = installmentMonthStart(anchor, nextInstallmentNumber);
      const isDueNow = now >= payableFrom;
      const isLate = now > windowEnd;
      const fmt = (d: Date) =>
        d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
      let reminderMessage: string | null = null;
      if (!isDueNow) {
        reminderMessage = `Installment #${nextInstallmentNumber} can be paid from ${fmt(payableFrom)}. It is due on ${fmt(windowStart)} (pay by ${fmt(windowEnd)}).`;
      } else if (isLate) {
        reminderMessage = `Installment #${nextInstallmentNumber} was due by ${fmt(windowEnd)}. You can still pay it now.`;
      } else {
        reminderMessage = `Please pay installment #${nextInstallmentNumber} for this month to continue your scheme. Due ${fmt(windowStart)}, pay by ${fmt(windowEnd)} (${PAYMENT_WINDOW_EXTRA_DAYS}-day window).`;
      }
      return {
        installmentNumber: nextInstallmentNumber,
        amount: scheme.monthly_installment,
        windowStartDate: windowStart,
        dueDate: windowEnd,
        graceEndDate: windowEnd,
        isDueNow,
        isInGracePeriod: false,
        isReminderDay10: false,
        isLate,
        opensAt: isDueNow ? null : payableFrom,
        reminderMessage,
      };
    }

    const dueDate = scheme.next_due_date ? new Date(scheme.next_due_date) : this.computeNextDueDate(scheme.total_installments_paid, null)!;
    const windowStartDate = new Date(dueDate.getFullYear(), dueDate.getMonth(), 1, 0, 0, 0);
    const graceEndDate = new Date(
      dueDate.getFullYear(),
      dueDate.getMonth(),
      scheme.scheme_type?.grace_day_end || 15,
      23,
      59,
      59,
    );

    const sameMonth = now.getFullYear() === dueDate.getFullYear() && now.getMonth() === dueDate.getMonth();
    const day = now.getDate();
    const isReminderDay10 = nextInstallmentNumber > 1 && sameMonth && day === 10;
    const isInGracePeriod = nextInstallmentNumber > 1 && sameMonth && day > 10 && day <= 15;
    const isDueNow = nextInstallmentNumber === 1 || (sameMonth && day >= 1 && day <= 15) || now >= windowStartDate;

    let reminderMessage: string | null = null;
    if (isReminderDay10) {
      reminderMessage =
        'Reminder (10th): Please pay your installment amount today, otherwise your scheme may automatically cancel/stop after the 15th grace date and you will not receive accumulated gold weight or the 80% first-installment benefit (only principal paid is refunded).';
    } else if (isInGracePeriod) {
      reminderMessage =
        'Grace Period Active (11th–15th): Pay by the 15th to continue your scheme and keep your gold accumulation and 80% showroom benefit.';
    }

    return {
      installmentNumber: nextInstallmentNumber,
      amount: scheme.monthly_installment,
      windowStartDate,
      dueDate,
      graceEndDate,
      isDueNow,
      isInGracePeriod,
      isReminderDay10,
      isLate: false,
      opensAt: null,
      reminderMessage,
    };
  }

  /**
   * Generates a real backend PDF statement buffer from verified database records.
   */
  async generateStatementPdf(schemeId: string, requestUserId?: string, userRole?: string) {
    const statementRes = await this.getSchemeStatement(schemeId, requestUserId, userRole);
    const { scheme, customer, passbook } = statementRes.data;

    const buffer = buildSchemeStatementPdf({
      scheme: {
        schemeNumber: scheme.schemeNumber,
        status: scheme.status,
        monthlyInstallment: scheme.monthlyInstallment,
        openingSource: scheme.attribution.openingSource,
        branchName: scheme.branch.name,
        createdAt: scheme.createdAt,
        startDate: scheme.startDate,
        maturityDate: scheme.maturityDate,
        bonusCreditedAmount: scheme.bonusCreditedAmount,
        bonusCreditedAt: scheme.bonusCreditedAt,
      },
      customer: {
        name: customer.name,
        phone: customer.phone,
      },
      passbook,
    });

    return {
      buffer,
      filename: `${scheme.schemeNumber}-Statement.pdf`,
    };
  }

  /**
   * Statement download for phones: a short-lived signed URL the app opens in the browser (which saves the PDF).
   * Access is checked here (customers only their own schemes) before the link is issued.
   */
  async createStatementDownloadLink(schemeId: string, requestUserId?: string, userRole?: string) {
    const scheme = await this.prisma.scheme.findUnique({ where: { id: schemeId }, select: { customer_id: true } });
    if (!scheme) throw new NotFoundException(`Scheme with ID ${schemeId} not found`);
    if (userRole === Role.CUSTOMER && scheme.customer_id !== requestUserId) {
      throw new ForbiddenException('Access denied to other customer schemes');
    }
    const { exp, sig } = createStatementSignature(schemeId);
    const base = (process.env.PUBLIC_BACKEND_URL || '').replace(/\/+$/, '');
    const path = `/api/public/scheme-statements/${encodeURIComponent(schemeId)}/pdf?exp=${exp}&sig=${sig}`;
    return {
      success: true,
      data: { url: `${base}${path}`, path, expiresAt: new Date(exp * 1000).toISOString() },
    };
  }

  /** Statement PDF for a signed link created by createStatementDownloadLink. */
  async generateStatementPdfFromSignedLink(schemeId: string, exp: number, sig: string) {
    if (!verifyStatementSignature(schemeId, exp, sig)) {
      throw new ForbiddenException('This statement link is invalid or has expired. Please download it again from the app.');
    }
    // Access was verified when the link was issued
    return this.generateStatementPdf(schemeId);
  }

  /**
   * Customer receipt download: returns a short-lived signed URL for one installment receipt PDF.
   * Customers may only request receipts for their own schemes.
   */
  async createReceiptDownloadLink(schemeId: string, receiptNumber: string, requestUserId?: string, userRole?: string) {
    const payment = await this.prisma.schemePayment.findUnique({
      where: { receipt_number: receiptNumber },
      select: { scheme_id: true, payment_status: true, scheme: { select: { customer_id: true } } },
    });
    if (!payment || payment.scheme_id !== schemeId || payment.payment_status !== 'SUCCESSFUL') {
      throw new NotFoundException(`Receipt ${receiptNumber} not found for this scheme`);
    }
    if (userRole === Role.CUSTOMER && payment.scheme.customer_id !== requestUserId) {
      throw new ForbiddenException('Access denied to other customer receipts');
    }

    const { exp, sig } = createReceiptSignature(receiptNumber);
    const base = (process.env.PUBLIC_BACKEND_URL || '').replace(/\/+$/, '');
    const path = `/api/public/scheme-receipts/${encodeURIComponent(receiptNumber)}/pdf?exp=${exp}&sig=${sig}`;
    return {
      success: true,
      data: { url: `${base}${path}`, path, expiresAt: new Date(exp * 1000).toISOString() },
    };
  }

  /** Build the receipt PDF for a signed link created by createReceiptDownloadLink. */
  async generateReceiptPdfFromSignedLink(receiptNumber: string, exp: number, sig: string) {
    if (!verifyReceiptSignature(receiptNumber, exp, sig)) {
      throw new ForbiddenException('This receipt link is invalid or has expired. Please download it again from the app.');
    }
    const payment = await this.prisma.schemePayment.findUnique({
      where: { receipt_number: receiptNumber },
      include: {
        customer: true,
        branch: true,
        scheme: { include: { scheme_type: true } },
        recorded_by_employee: { select: { name: true } },
      },
    });
    if (!payment || payment.payment_status !== 'SUCCESSFUL') {
      throw new NotFoundException(`Receipt ${receiptNumber} not found`);
    }

    // Gold accumulated up to and including this installment
    const upTo = await this.prisma.schemePayment.aggregate({
      where: {
        scheme_id: payment.scheme_id,
        payment_status: 'SUCCESSFUL',
        installment_number: { lte: payment.installment_number },
      },
      _sum: { gold_weight_credited_gm: true },
    });

    const buffer = buildSchemeReceiptPdf({
      receiptNumber: payment.receipt_number,
      paidAt: payment.paid_at,
      schemeNumber: payment.scheme.scheme_number,
      schemeName: payment.scheme.scheme_type.name,
      installmentNumber: payment.installment_number,
      totalInstallments: payment.scheme.scheme_type.duration_months,
      amount: payment.amount,
      goldRatePer10Gm: payment.gold_rate_per_gm * 10,
      goldWeightCreditedGm: payment.gold_weight_credited_gm,
      totalGoldAccumulatedGm: upTo._sum.gold_weight_credited_gm ?? payment.gold_weight_credited_gm,
      paymentMode: String(payment.payment_mode),
      transactionReference: payment.transaction_reference || payment.gateway_payment_id,
      branchName: payment.branch.name,
      customerName: payment.customer.full_name || 'SARA Royal Patron',
      customerPhone: payment.customer.phone,
      receivedBy: payment.recorded_by_employee?.name || (payment.gateway_payment_id ? 'Online (Razorpay)' : null),
    });
    return { buffer, filename: `${payment.receipt_number}.pdf` };
  }

  /**
   * 5. Search / Filter Schemes for Staff and Admin (enforces branch access for non-admin staff)
   */
  async findSchemes(
    filters: {
      branchId?: string;
      search?: string;
      status?: SchemeStatus;
      openingSource?: SchemeOpeningSource;
      limit?: number;
      offset?: number;
    },
    actor?: { userId: string; role: string },
  ) {
    const where: any = {};

    if (actor) {
      const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorizedBranchIds !== null) {
        if (filters.branchId && !authorizedBranchIds.includes(filters.branchId)) {
          throw new ForbiddenException('Access denied to unauthorized branch schemes');
        }
        where.branch_id = filters.branchId ? filters.branchId : { in: authorizedBranchIds };
      } else if (filters.branchId) {
        where.branch_id = filters.branchId;
      }
    } else if (filters.branchId) {
      where.branch_id = filters.branchId;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.openingSource) {
      where.opening_source = filters.openingSource;
    }
    if (filters.search) {
      where.OR = [
        { scheme_number: { contains: filters.search, mode: 'insensitive' } },
        { customer: { phone: { contains: filters.search } } },
        { customer: { full_name: { contains: filters.search, mode: 'insensitive' } } },
      ];
    }

    const [total, schemes] = await Promise.all([
      this.prisma.scheme.count({ where }),
      this.prisma.scheme.findMany({
        where,
        take: filters.limit || 50,
        skip: filters.offset || 0,
        orderBy: { created_at: 'desc' },
        include: {
          customer: true,
          branch: true,
          scheme_type: true,
          opened_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      }),
    ]);

    return {
      success: true,
      total,
      data: schemes.map((s) => this.formatSchemeResponse(s)),
    };
  }

  /**
   * Standardizes scheme attribution and response formatting.
   */
  private formatSchemeResponse(scheme: any) {
    const isSelfEnrollment = scheme.opening_source === SchemeOpeningSource.SELF_ENROLLMENT;

    return {
      id: scheme.id,
      schemeNumber: scheme.scheme_number,
      status: scheme.status,
      scheduleRule: scheme.schedule_rule || 'MONTH_WINDOW',
      monthlyInstallment: scheme.monthly_installment,
      isAmountLocked: Boolean(scheme.is_amount_locked),
      totalInstallmentsPaid: scheme.total_installments_paid,
      totalAmountPaid: scheme.total_amount_paid,
      totalGoldWeightGm: Number((scheme.total_gold_weight_gm || 0).toFixed(3)),
      termsAcceptedAt: scheme.terms_accepted_at,
      termsVersion: scheme.terms_version,
      startDate: scheme.start_date,
      nextDueDate: scheme.next_due_date,
      completedAt: scheme.completed_at,
      maturityDate: scheme.maturity_date,
      maturedAt: scheme.matured_at,
      bonusCreditedAt: scheme.bonus_credited_at,
      bonusCreditedAmount: scheme.bonus_credited_amount,
      cancellationRequestedAt: scheme.cancellation_requested_at,
      cancellationReason: scheme.cancellation_reason,
      cancelledAt: scheme.cancelled_at,
      refundEligibleAmount: scheme.refund_eligible_amount,
      createdAt: scheme.created_at,
      schemeType: {
        id: scheme.scheme_type?.id,
        code: scheme.scheme_type?.code || 'SUVARNA_SAMRUDDHI',
        name: scheme.scheme_type?.name || 'Sara Suvarna Samruddhi',
        durationMonths: scheme.scheme_type?.duration_months || 10,
        bonusPercentage: scheme.scheme_type?.maturity_bonus_percentage || 80,
      },
      branch: {
        id: scheme.branch?.id,
        name: scheme.branch?.name,
        code: scheme.branch?.code,
        city: scheme.branch?.city,
      },
      customer: scheme.customer
        ? {
            id: scheme.customer.id,
            name: scheme.customer.full_name || 'SARA Royal Patron',
            phone: scheme.customer.phone,
          }
        : undefined,
      attribution: {
        openingSource: isSelfEnrollment ? 'Self Enrollment' : 'Sales Executive',
        salesExecutiveName: isSelfEnrollment
          ? 'Self Enrolled'
          : scheme.opened_by_employee?.name || 'Sales Executive',
        employeeCode: isSelfEnrollment
          ? 'SELF / ONLINE'
          : scheme.opened_by_employee?.employee_code || 'STAFF',
        actualEmployeeId: isSelfEnrollment ? null : scheme.opened_by_employee_id,
      },
    };
  }
}
