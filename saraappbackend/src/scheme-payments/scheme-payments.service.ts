import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { setPriceFirstMessage } from '../common/utils/rate-rules.util';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  RecordSchemePaymentDto,
  InitiateRazorpayOrderDto,
  VerifyRazorpayPaymentDto,
  RecordPaymentFailureDto,
} from './dto/record-payment.dto';
import {
  actualMaturityDate,
  canPayInstallment,
  installmentWindow,
  plannedMaturityDate,
} from '../schemes/payment-date-schedule.util';
import { SchemesService } from '../schemes/schemes.service';
import { PaymentMode, PaymentStatus, Role, SchemeStatus, SchemeScheduleRule } from '@prisma/client';
import { getAuthorizedBranchIds } from '../common/utils/branch-access.util';
import { goldRatePer10Gm as goldRatePer10GmFromRate } from '../common/utils/metal-rate.util';

@Injectable()
export class SchemePaymentsService {
  constructor(
    private prisma: PrismaService,
    private schemesService: SchemesService,
  ) {}

  private async generateReceiptNumber(branchCode: string): Promise<string> {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `RCT-${branchCode.toUpperCase()}-${yy}${mm}-`;

    const count = await this.prisma.schemePayment.count({
      where: {
        receipt_number: { startsWith: prefix },
      },
    });

    const sequence = String(count + 1).padStart(5, '0');
    return `${prefix}${sequence}`;
  }

  /**
   * Live Rates store the 22K gold price per 10 grams (unit '10GM'). Converts to per-gram and calculates 3-decimal weight.
   */
  private async calculateGoldCredit(amount: number) {
    const goldRate = await this.prisma.metalRate.findFirst({
      where: { material: 'GOLD', purity: '22K', is_active: true },
      orderBy: { effective_from: 'desc' },
    });

    const goldRatePer10Gm = goldRate ? goldRatePer10GmFromRate(goldRate.rate, goldRate.unit) : 0;
    // Gold weight is never credited at a guessed rate
    if (goldRatePer10Gm <= 0) throw new BadRequestException(setPriceFirstMessage('GOLD', '22K'));
    const goldRatePerGm = Number((goldRatePer10Gm / 10).toFixed(2));
    const creditedGoldWeight = Number((amount / goldRatePerGm).toFixed(3));

    return {
      goldRatePer10Gm,
      goldRatePerGm,
      creditedGoldWeight,
    };
  }

  private async validateSchemeForInstallment(
    schemeId: string,
    installmentNumber: number,
    amount?: number,
    customerIdCheck?: string,
  ) {
    // Sync time-based rules (e.g., overdue past 15th auto-cancels before accepting payment)
    await this.schemesService.syncSchemeLifecycle(schemeId);

    const scheme = await this.prisma.scheme.findUnique({
      where: { id: schemeId },
      include: {
        customer: true,
        branch: true,
        scheme_type: true,
      },
    });

    if (!scheme) {
      throw new NotFoundException(`Scheme with ID ${schemeId} not found`);
    }

    if (customerIdCheck && scheme.customer_id !== customerIdCheck) {
      throw new ForbiddenException('You can only make payments for your own scheme');
    }

    const canAcceptPayment =
      scheme.status === SchemeStatus.ACTIVE ||
      (scheme.status === SchemeStatus.PAYMENT_PENDING && scheme.total_installments_paid === 0);

    if (!canAcceptPayment) {
      throw new BadRequestException(`Cannot accept payment for ${scheme.status.toLowerCase()} scheme`);
    }

    if (amount !== undefined && amount !== scheme.monthly_installment) {
      throw new BadRequestException(
        `Payment amount (₹${amount}) must exactly match the fixed monthly installment (₹${scheme.monthly_installment})`,
      );
    }

    const maxInstallments = scheme.scheme_type.duration_months || 10;
    if (installmentNumber > maxInstallments) {
      throw new BadRequestException(
        `Customer only pays ${maxInstallments} installments. The 11th month is the maturity bonus month.`,
      );
    }

    const existingPayment = await this.prisma.schemePayment.findFirst({
      where: {
        scheme_id: schemeId,
        installment_number: installmentNumber,
        payment_status: PaymentStatus.SUCCESSFUL,
      },
    });

    if (existingPayment) {
      throw new ConflictException(
        `Installment #${installmentNumber} has already been recorded on ${existingPayment.paid_at.toISOString().slice(0, 10)} (Receipt: ${existingPayment.receipt_number})`,
      );
    }

    const expectedNextInstallment = scheme.total_installments_paid + 1;
    if (installmentNumber !== expectedNextInstallment) {
      throw new BadRequestException(
        `Invalid installment number. Expected next installment is #${expectedNextInstallment}, but received #${installmentNumber}`,
      );
    }

    // PAYMENT_DATE schemes: an installment can be paid from the 1st of its month (late payment is allowed)
    if (scheme.schedule_rule === SchemeScheduleRule.PAYMENT_DATE) {
      const check = canPayInstallment(scheme.start_date, installmentNumber, new Date());
      if (!check.allowed && check.opensAt) {
        const opens = check.opensAt.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        throw new BadRequestException(
          `Installment #${installmentNumber} is not open yet. It can be paid from ${opens}.`,
        );
      }
    }

    return scheme;
  }

  /**
   * Shared transactional finalizer used by Cashier Counter, Razorpay Verify, and Razorpay Webhook.
   */
  private async finalizeSuccessfulPayment(params: {
    scheme: any;
    installmentNumber: number;
    amount: number;
    paymentMode: PaymentMode;
    transactionReference?: string;
    gatewayOrderId?: string;
    gatewayPaymentId?: string;
    cashier?: { id: string; name: string; employee_code: string | null } | null;
    remarks?: string;
  }) {
    const { scheme, installmentNumber, amount, paymentMode, transactionReference, gatewayOrderId, gatewayPaymentId, cashier, remarks } = params;

    // Idempotency check if gatewayPaymentId already credited
    if (gatewayPaymentId) {
      const existingByGateway = await this.prisma.schemePayment.findUnique({
        where: { gateway_payment_id: gatewayPaymentId },
        include: {
          customer: true,
          branch: true,
          recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      });
      if (existingByGateway) {
        return this.formatReceiptPayload(existingByGateway, scheme, scheme.total_installments_paid);
      }
    }

    const { goldRatePer10Gm, goldRatePerGm, creditedGoldWeight } = await this.calculateGoldCredit(amount);
    const receiptNumber = await this.generateReceiptNumber(scheme.branch.code);
    const paidAt = new Date();
    const maxInstallments = scheme.scheme_type.duration_months || 10;

    const [payment, updatedScheme] = await this.prisma.$transaction(async (tx) => {
      const p = await tx.schemePayment.create({
        data: {
          receipt_number: receiptNumber,
          scheme_id: scheme.id,
          customer_id: scheme.customer_id,
          branch_id: scheme.branch_id,
          installment_number: installmentNumber,
          amount,
          gold_rate_per_gm: goldRatePerGm,
          gold_weight_credited_gm: creditedGoldWeight,
          payment_mode: paymentMode,
          transaction_reference: transactionReference || gatewayPaymentId,
          gateway_order_id: gatewayOrderId,
          gateway_payment_id: gatewayPaymentId,
          payment_status: PaymentStatus.SUCCESSFUL,
          recorded_by_employee_id: cashier?.id || null,
          paid_at: paidAt,
          remarks,
        },
        include: {
          customer: true,
          branch: true,
          recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      });

      if (gatewayOrderId) {
        await tx.schemePaymentAttempt.updateMany({
          where: { gateway_order_id: gatewayOrderId },
          data: {
            status: PaymentStatus.SUCCESSFUL,
            gateway_payment_id: gatewayPaymentId,
          },
        });
      }

      const nextPaidCount = scheme.total_installments_paid + 1;
      const nextTotalAmount = scheme.total_amount_paid + amount;
      const nextTotalGold = Number((scheme.total_gold_weight_gm + creditedGoldWeight).toFixed(3));

      const updateData: any = {
        total_installments_paid: nextPaidCount,
        total_amount_paid: nextTotalAmount,
        total_gold_weight_gm: nextTotalGold,
        is_amount_locked: true,
      };

      const isPaymentDateRule = scheme.schedule_rule === SchemeScheduleRule.PAYMENT_DATE;
      // PAYMENT_DATE: the first payment's date anchors every due date
      const anchor: Date = nextPaidCount === 1 ? paidAt : new Date(scheme.start_date ?? paidAt);

      if (nextPaidCount === 1) {
        updateData.start_date = paidAt;
        updateData.status = SchemeStatus.ACTIVE;
        updateData.maturity_date = isPaymentDateRule
          ? plannedMaturityDate(paidAt, maxInstallments)
          : this.schemesService.calculateEstimatedMaturityDate(paidAt);
      }

      if (isPaymentDateRule) {
        if (nextPaidCount < maxInstallments) {
          updateData.next_due_date = installmentWindow(anchor, nextPaidCount + 1).windowStart;
        } else {
          // Last installment: matures the day after its window, or on the payment day if paid late
          updateData.status = SchemeStatus.COMPLETED;
          updateData.completed_at = paidAt;
          updateData.maturity_date = actualMaturityDate(anchor, maxInstallments, paidAt);
          updateData.next_due_date = null;
        }
      } else if (nextPaidCount < maxInstallments) {
        updateData.next_due_date = this.schemesService.computeNextDueDate(nextPaidCount, paidAt);
      } else {
        // 10th installment paid -> COMPLETED; maturityDate = last day of this month (MATURED then, bonus on 1st of next month)
        const { maturityDate } = this.schemesService.calculateMonthEndMaturity(paidAt);
        updateData.status = SchemeStatus.COMPLETED;
        updateData.completed_at = paidAt;
        updateData.maturity_date = maturityDate;
        updateData.next_due_date = null;
      }

      const s = await tx.scheme.update({
        where: { id: scheme.id },
        data: updateData,
      });

      await tx.auditLog.create({
        data: {
          user_id: cashier?.id || null,
          action: 'SCHEME_INSTALLMENT_PAYMENT',
          record_type: 'SchemePayment',
          record_id: p.id,
          new_values: {
            receiptNumber: p.receipt_number,
            amount: p.amount,
            installment: p.installment_number,
            goldRatePer10Gm,
            creditedGoldWeight,
            mode: paymentMode,
          },
          reason: cashier
            ? `Installment #${p.installment_number} recorded by Cashier ${cashier.name}`
            : `Installment #${p.installment_number} paid online via ${paymentMode}`,
        },
      });

      return [p, s];
    });

    return this.formatReceiptPayload(payment, updatedScheme, updatedScheme.total_installments_paid, scheme.branch);
  }

  private formatReceiptPayload(payment: any, schemeState: any, totalPaidCount: number, branchOverride?: any) {
    const branch = branchOverride || payment.branch;
    const isCashier = !!payment.recorded_by_employee;

    return {
      success: true,
      message: `Payment of ₹${payment.amount.toLocaleString('en-IN')} recorded successfully for Installment #${payment.installment_number}`,
      data: {
        receiptNumber: payment.receipt_number,
        paidAt: payment.paid_at,
        schemeNumber: schemeState.scheme_number || payment.scheme?.scheme_number,
        customerName: payment.customer.full_name || 'SARA Patron',
        customerPhone: payment.customer.phone,
        installmentNumber: payment.installment_number,
        amount: payment.amount,
        goldRatePerGm: payment.gold_rate_per_gm,
        goldRatePer10Gm: Number((payment.gold_rate_per_gm * 10).toFixed(2)),
        goldWeightCreditedGm: Number(payment.gold_weight_credited_gm.toFixed(3)),
        totalGoldAccumulatedGm: Number((schemeState.total_gold_weight_gm || 0).toFixed(3)),
        totalInstallmentsPaid: totalPaidCount,
        schemeStatus: schemeState.status,
        isSchemeCompleted: schemeState.status === SchemeStatus.COMPLETED || schemeState.status === SchemeStatus.MATURED,
        isSchemeMatured: schemeState.status === SchemeStatus.MATURED,
        paymentMode: payment.payment_mode,
        transactionRef: payment.transaction_reference || payment.gateway_payment_id,
        cashier: {
          name: isCashier ? payment.recorded_by_employee.name : 'Online (Razorpay)',
          employeeCode: isCashier ? payment.recorded_by_employee.employee_code || 'STAFF' : 'RAZORPAY',
        },
        branch: {
          name: branch.name,
          code: branch.code,
          address: branch.address,
          city: branch.city,
          phone: branch.phone,
        },
      },
    };
  }

  /**
   * 1. Cashier records counter installment payment (enforces branch access for branch staff)
   */
  async recordPayment(
    cashierActorOrId: string | { userId: string; role: string },
    dto: RecordSchemePaymentDto,
  ) {
    const actor =
      typeof cashierActorOrId === 'string'
        ? { userId: cashierActorOrId, role: Role.SUPER_ADMIN }
        : cashierActorOrId;

    const cashier = await this.prisma.user.findUnique({ where: { id: actor.userId } });
    if (!cashier) {
      throw new NotFoundException('Cashier account not found');
    }

    const scheme = await this.validateSchemeForInstallment(dto.scheme_id, dto.installment_number, dto.amount);
    const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
    if (authorizedBranchIds !== null && !authorizedBranchIds.includes(scheme.branch_id)) {
      throw new ForbiddenException(
        'Access denied: you are not assigned to the branch for this scheme.',
      );
    }

    return this.finalizeSuccessfulPayment({
      scheme,
      installmentNumber: dto.installment_number,
      amount: dto.amount,
      paymentMode: dto.payment_mode,
      transactionReference: dto.transaction_reference,
      cashier,
      remarks: dto.remarks,
    });
  }

  private isSandboxGatewayEnabled(): boolean {
    const mode = (process.env.PAYMENT_GATEWAY_MODE || '').toLowerCase().trim();
    if (mode === 'sandbox') {
      return true;
    }
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    return (
      !keyId ||
      !keySecret ||
      keyId.includes('placeholder') ||
      keyId.includes('your_') ||
      keySecret.includes('placeholder')
    );
  }

  /**
   * 2. Customer initiates Razorpay Order for an installment (auto-runs in Sandbox without keys)
   */
  async initiateRazorpayOrder(customerId: string, dto: InitiateRazorpayOrderDto) {
    const scheme = await this.validateSchemeForInstallment(
      dto.scheme_id,
      dto.installment_number,
      undefined,
      customerId,
    );
    // Checked before the customer pays: without a gold rate the payment could not be credited
    await this.calculateGoldCredit(1);

    const amountPaise = Math.round(scheme.monthly_installment * 100);
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const useSandbox = this.isSandboxGatewayEnabled();

    let orderId = `order_rzp_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
    let isTestMode = true;

    if (!useSandbox) {
      const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt: `${scheme.scheme_number}_INST_${dto.installment_number}`.slice(0, 40),
          notes: {
            schemeId: scheme.id,
            schemeNumber: scheme.scheme_number,
            installmentNumber: String(dto.installment_number),
            customerId,
          },
        }),
      });

      if (!rzpRes.ok) {
        const errBody = await rzpRes.text();
        throw new BadRequestException(`Razorpay order creation failed: ${errBody}`);
      }

      const rzpOrder: any = await rzpRes.json();
      orderId = rzpOrder.id;
      isTestMode = false;
    }

    const attempt = await this.prisma.schemePaymentAttempt.create({
      data: {
        scheme_id: scheme.id,
        customer_id: customerId,
        installment_number: dto.installment_number,
        amount: scheme.monthly_installment,
        payment_mode: dto.payment_mode || PaymentMode.RAZORPAY,
        gateway_order_id: orderId,
        status: PaymentStatus.PENDING,
      },
    });

    return {
      success: true,
      data: {
        attemptId: attempt.id,
        orderId,
        amount: scheme.monthly_installment,
        amountPaise,
        currency: 'INR',
        keyId: keyId || 'rzp_test_sara_sandbox',
        isTestMode,
        installmentNumber: dto.installment_number,
        schemeNumber: scheme.scheme_number,
        customerName: scheme.customer.full_name || 'SARA Patron',
        customerPhone: scheme.customer.phone,
      },
    };
  }

  /**
   * 3. Server-side Razorpay signature verification & idempotent credit
   */
  async verifyRazorpayPayment(customerId: string, dto: VerifyRazorpayPaymentDto) {
    const attempt = await this.prisma.schemePaymentAttempt.findUnique({
      where: { gateway_order_id: dto.razorpay_order_id },
    });
    if (!attempt || attempt.customer_id !== customerId) {
      throw new NotFoundException('Payment order attempt not found');
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
    const isSandboxOrder =
      dto.razorpay_order_id.startsWith('order_rzp_') && this.isSandboxGatewayEnabled();

    if (!isSandboxOrder) {
      const expectedSig = createHmac('sha256', keySecret)
        .update(`${dto.razorpay_order_id}|${dto.razorpay_payment_id}`)
        .digest('hex');

      const sigBuf = Buffer.from(dto.razorpay_signature, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        await this.prisma.schemePaymentAttempt.update({
          where: { id: attempt.id },
          data: {
            status: PaymentStatus.FAILED,
            gateway_payment_id: dto.razorpay_payment_id,
            failure_reason: 'Razorpay signature verification failed',
          },
        });
        throw new BadRequestException('Invalid Razorpay payment signature');
      }
    }

    const scheme = await this.validateSchemeForInstallment(
      dto.scheme_id,
      dto.installment_number,
      attempt.amount,
      customerId,
    );

    return this.finalizeSuccessfulPayment({
      scheme,
      installmentNumber: dto.installment_number,
      amount: attempt.amount,
      paymentMode: dto.payment_mode || PaymentMode.RAZORPAY,
      gatewayOrderId: dto.razorpay_order_id,
      gatewayPaymentId: dto.razorpay_payment_id,
      transactionReference: dto.razorpay_payment_id,
      cashier: null,
      remarks: 'Online Razorpay customer installment',
    });
  }

  /**
   * 4. Records a failed Razorpay / customer payment attempt without blocking retry or altering scheme status
   */
  async recordPaymentFailure(customerId: string, dto: RecordPaymentFailureDto) {
    const attempt = await this.prisma.schemePaymentAttempt.findUnique({
      where: { gateway_order_id: dto.gateway_order_id },
    });
    if (!attempt || attempt.customer_id !== customerId) {
      throw new NotFoundException('Payment order attempt not found');
    }

    const updated = await this.prisma.schemePaymentAttempt.update({
      where: { id: attempt.id },
      data: {
        status: PaymentStatus.FAILED,
        failure_reason: dto.failure_reason,
      },
    });

    return {
      success: true,
      message: 'Failed payment attempt logged. You may retry your installment payment.',
      data: updated,
    };
  }

  /**
   * 5. Idempotent Razorpay Webhook Handler
   */
  async handleRazorpayWebhook(rawBody: any, signature?: string) {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    if (!this.isSandboxGatewayEnabled() && webhookSecret && signature) {
      const payloadStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
      const expected = createHmac('sha256', webhookSecret).update(payloadStr).digest('hex');
      if (signature !== expected) {
        throw new BadRequestException('Invalid webhook signature');
      }
    }

    const event = rawBody?.event;
    const entity = rawBody?.payload?.payment?.entity;
    const orderId = entity?.order_id;
    const paymentId = entity?.id;

    if (!orderId) {
      return { success: true, ignored: true };
    }

    const attempt = await this.prisma.schemePaymentAttempt.findUnique({
      where: { gateway_order_id: orderId },
    });
    if (!attempt) {
      return { success: true, ignored: true, reason: 'Order not tracked' };
    }

    if (event === 'payment.captured' && paymentId) {
      const existing = await this.prisma.schemePayment.findUnique({
        where: { gateway_payment_id: paymentId },
      });
      if (existing) {
        return { success: true, idempotent: true, receiptNumber: existing.receipt_number };
      }

      const scheme = await this.validateSchemeForInstallment(
        attempt.scheme_id,
        attempt.installment_number,
        attempt.amount,
      );
      return this.finalizeSuccessfulPayment({
        scheme,
        installmentNumber: attempt.installment_number,
        amount: attempt.amount,
        paymentMode: attempt.payment_mode,
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentId,
        transactionReference: paymentId,
        cashier: null,
        remarks: 'Verified via Razorpay webhook',
      });
    }

    if (event === 'payment.failed') {
      await this.prisma.schemePaymentAttempt.update({
        where: { id: attempt.id },
        data: {
          status: PaymentStatus.FAILED,
          gateway_payment_id: paymentId || null,
          failure_reason: entity?.error_description || 'Gateway payment failed',
        },
      });
    }

    if (event === 'refund.processed' && paymentId) {
      await this.prisma.schemePaymentAttempt.updateMany({
        where: { gateway_payment_id: paymentId },
        data: { status: PaymentStatus.REFUNDED },
      });
    }

    return { success: true, processed: event };
  }

  /**
   * 6. Admin / Staff report of failed, pending, and refunded payment attempts
   */
  async getPaymentAttempts(filters: { status?: PaymentStatus; schemeId?: string; limit?: number }) {
    const where: any = {};
    if (filters.status) where.status = filters.status;
    if (filters.schemeId) where.scheme_id = filters.schemeId;

    const attempts = await this.prisma.schemePaymentAttempt.findMany({
      where,
      take: filters.limit || 100,
      orderBy: { created_at: 'desc' },
      include: {
        scheme: {
          select: {
            id: true,
            scheme_number: true,
            branch: { select: { name: true, code: true } },
            customer: { select: { full_name: true, phone: true } },
          },
        },
      },
    });

    return {
      success: true,
      data: attempts.map((a) => ({
        id: a.id,
        schemeId: a.scheme_id,
        schemeNumber: a.scheme.scheme_number,
        branchName: a.scheme.branch.name,
        customerName: a.scheme.customer.full_name || 'SARA Patron',
        customerPhone: a.scheme.customer.phone,
        installmentNumber: a.installment_number,
        amount: a.amount,
        paymentMode: a.payment_mode,
        gatewayOrderId: a.gateway_order_id,
        gatewayPaymentId: a.gateway_payment_id,
        status: a.status,
        failureReason: a.failure_reason,
        createdAt: a.created_at,
      })),
    };
  }

  /**
   * 7. Cashier payment history (branch-scoped for non-admin staff)
   */
  async getCashierHistory(
    cashierActorOrId: string | { userId: string; role: string },
    options: { branchId?: string; onlyMine?: boolean; date?: string; limit?: number; offset?: number },
  ) {
    const actor =
      typeof cashierActorOrId === 'string'
        ? { userId: cashierActorOrId, role: Role.SUPER_ADMIN }
        : cashierActorOrId;

    const where: any = {
      payment_status: PaymentStatus.SUCCESSFUL,
    };

    const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
    if (authorizedBranchIds !== null) {
      if (options.branchId && !authorizedBranchIds.includes(options.branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch payment history');
      }
      where.branch_id = options.branchId ? options.branchId : { in: authorizedBranchIds };
    } else if (options.branchId) {
      where.branch_id = options.branchId;
    }

    if (options.onlyMine !== false) {
      where.recorded_by_employee_id = actor.userId;
    }

    if (options.date) {
      const startOfDay = new Date(options.date);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(options.date);
      endOfDay.setHours(23, 59, 59, 999);
      where.paid_at = { gte: startOfDay, lte: endOfDay };
    }

    const [total, payments] = await Promise.all([
      this.prisma.schemePayment.count({ where }),
      this.prisma.schemePayment.findMany({
        where,
        take: options.limit || 50,
        skip: options.offset || 0,
        orderBy: { paid_at: 'desc' },
        include: {
          customer: { select: { id: true, full_name: true, phone: true } },
          scheme: { select: { id: true, scheme_number: true, monthly_installment: true } },
          branch: { select: { id: true, name: true, code: true } },
          recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      }),
    ]);

    const totalAmount = payments.reduce((sum, p) => sum + p.amount, 0);

    return {
      success: true,
      total,
      totalCollectedAmount: totalAmount,
      data: payments.map((p) => ({
        id: p.id,
        receiptNumber: p.receipt_number,
        paidAt: p.paid_at,
        amount: p.amount,
        installmentNumber: p.installment_number,
        goldRatePerGm: p.gold_rate_per_gm,
        goldRatePer10Gm: Number((p.gold_rate_per_gm * 10).toFixed(2)),
        goldWeightCreditedGm: Number(p.gold_weight_credited_gm.toFixed(3)),
        paymentMode: p.payment_mode,
        transactionRef: p.transaction_reference,
        customerName: p.customer.full_name || 'Customer',
        customerPhone: p.customer.phone,
        schemeNumber: p.scheme.scheme_number,
        branchName: p.branch.name,
        cashierName: p.recorded_by_employee?.name || 'Online (Razorpay)',
      })),
    };
  }

  /**
   * 8. Fetch single receipt by receipt number
   */
  async getReceipt(receiptNumber: string) {
    const payment = await this.prisma.schemePayment.findUnique({
      where: { receipt_number: receiptNumber },
      include: {
        customer: true,
        scheme: {
          include: { scheme_type: true },
        },
        branch: true,
        recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
      },
    });

    if (!payment) {
      throw new NotFoundException(`Receipt ${receiptNumber} not found`);
    }

    return {
      success: true,
      data: {
        receiptNumber: payment.receipt_number,
        paidAt: payment.paid_at,
        schemeNumber: payment.scheme.scheme_number,
        schemeType: payment.scheme.scheme_type.name,
        installmentNumber: payment.installment_number,
        totalInstallments: payment.scheme.scheme_type.duration_months,
        amount: payment.amount,
        goldRatePerGm: payment.gold_rate_per_gm,
        goldRatePer10Gm: Number((payment.gold_rate_per_gm * 10).toFixed(2)),
        goldWeightCreditedGm: Number(payment.gold_weight_credited_gm.toFixed(3)),
        totalGoldAccumulatedGm: Number(payment.scheme.total_gold_weight_gm.toFixed(3)),
        paymentMode: payment.payment_mode,
        transactionRef: payment.transaction_reference || payment.gateway_payment_id,
        remarks: payment.remarks,
        customer: {
          name: payment.customer.full_name || 'SARA Royal Patron',
          phone: payment.customer.phone,
        },
        cashier: {
          name: payment.recorded_by_employee?.name || 'Online (Razorpay)',
          employeeCode: payment.recorded_by_employee?.employee_code || 'RAZORPAY',
        },
        branch: {
          name: payment.branch.name,
          code: payment.branch.code,
          address: payment.branch.address,
          city: payment.branch.city,
          phone: payment.branch.phone,
        },
      },
    };
  }
}
