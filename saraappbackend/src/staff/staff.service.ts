import { BadRequestException, Injectable, ForbiddenException, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { splitFixedPrice } from '../pricing-engine/fixed-price.util';
import { calculatePrice } from '../pricing-engine/price-kernel';
import { applyInvoiceRounding } from '../common/utils/document-series.util';
import { CreateQuotationDto, MakingChargeType } from './dto/create-quotation.dto';
import { CollectReceiptDto } from './dto/collect-receipt.dto';
import { Role, PaymentStatus, SchemeOpeningSource, AssignmentStatus } from '@prisma/client';
import { getAuthorizedBranchIds } from '../common/utils/branch-access.util';
import { normalizePhone } from '../common/utils/phone.util';

@Injectable()
export class StaffService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly pricingEngine?: PricingEngineService,
  ) {}

  private get pricing() {
    return this.pricingEngine ?? new PricingEngineService(this.prisma);
  }

  /**
   * Sales Executive: Live Quotation Generator backed by the unified PricingEngineService.
   */
  async calculateQuotation(
    dto: CreateQuotationDto,
    staffName: string = 'Sales Executive',
    actorRole?: string,
  ) {
    if (dto.product_sku?.trim()) return this.quoteProduct(dto, dto.product_sku.trim(), staffName);
    const isFixedMaking = dto.making_charge_type === MakingChargeType.FIXED;
    const priced = await this.pricing.computeLineItemsPricing(
      [
        {
          item_name: dto.product_name,
          material: dto.material,
          purity: dto.purity,
          quantity: 1,
          net_weight_gm: dto.weight_gm,
          rate_per_gm: dto.rate_per_gram,
          ...(isFixedMaking && dto.making_charge_value !== undefined
            ? { making_charge: dto.making_charge_value }
            : dto.making_charge_value !== undefined
              ? { making_charge_percent: dto.making_charge_value }
              : { applyDefaultMakingCharge: true }),
          stone_charge: dto.diamond_or_stone_val || 0,
          discount_amount: dto.discount_amount || 0,
        },
      ],
      {
        branchId: dto.branch_id,
        actorRole,
        enforceManualOverridePolicy: true,
        // A quotation may be for a custom order, so staff can type its making and stone charges
        allowTypedCharges: true,
      },
    );

    const line = priced.items[0];
    const quotationId = `QTE-${Date.now().toString().slice(-6)}`;

    return {
      success: true,
      data: {
        quotationId,
        createdAt: new Date().toISOString(),
        staffName,
        customerName: dto.customer_name,
        customerPhone: normalizePhone(dto.customer_phone),
        product: {
          id: dto.product_id,
          name: dto.product_name,
          material: line.material,
          purity: line.purity,
          weightGm: line.net_weight_gm,
          ratePerGram: line.rate_per_gm,
        },
        breakup: {
          goldValue: line.metal_value,
          makingCharge: line.making_charge,
          makingChargeRate:
            dto.making_charge_value ?? line.making_charge_percent,
          makingChargeType: dto.making_charge_type ?? MakingChargeType.PERCENT,
          stoneValue: line.stone_charge,
          discount: line.discount_amount,
          taxableSubtotal: line.taxable_amount,
          gstRate: `${line.gst_rate}%`,
          gstAmount: line.gst_amount,
          roundingAmount: priced.roundingAmount,
          finalPayableTotal: priced.grossBillTotal,
        },
        validTill: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      },
    };
  }

  /** Quotation for a product of the catalogue, by its code: the price of the product, less a typed discount. */
  private async quoteProduct(dto: CreateQuotationDto, sku: string, staffName: string) {
    const product = await this.prisma.product.findFirst({
      where: { sku: { equals: sku, mode: 'insensitive' }, is_deleted: false },
      include: { components: true },
    });
    if (!product) throw new NotFoundException(`No product with code ${sku}`);
    const price = await this.pricing.calculatePriceBreakup(product.id, { branchId: dto.branch_id });
    if (price.rate_missing || price.price <= 0) {
      throw new BadRequestException(`${product.sku}: ${price.rate_missing ?? 'This product has no price.'}`);
    }

    const parts = price.price_breakup;
    const typed = dto.discount_amount ?? 0;
    let amounts: { discount: number; taxable: number; gst: number; total: number };
    let roundingAmount = 0;
    if (price.fixed_price) {
      amounts = splitFixedPrice(price.price, price.gst_rate, { amount: typed });
    } else {
      // The bigger of the discount rule and the typed discount applies, as on a bill
      amounts = calculatePrice({ metals: [], stone: parts.subtotal, typed_discount: { amount: Math.max(parts.discount, typed) }, gst_rate: price.gst_rate });
      const rounded = applyInvoiceRounding(amounts.total, price.rounding_mode);
      roundingAmount = rounded.roundingAmount;
      amounts = { ...amounts, total: rounded.roundedTotal };
    }

    const metal = product.components.find((c) => c.component_type === 'METAL');
    return {
      success: true,
      data: {
        quotationId: `QTE-${Date.now().toString().slice(-6)}`,
        createdAt: new Date().toISOString(),
        staffName,
        customerName: dto.customer_name,
        customerPhone: normalizePhone(dto.customer_phone),
        product: {
          id: product.id,
          sku: product.sku,
          name: product.name,
          material: metal?.material ?? '',
          purity: price.fixed_price ? '' : (metal?.purity ?? ''),
          weightGm: product.net_weight ?? metal?.weight ?? 0,
          ratePerGram: price.metal_rate ?? 0,
        },
        fixedPrice: Boolean(price.fixed_price),
        breakup: {
          goldValue: parts.gold,
          makingCharge: parts.making,
          makingChargeRate: 0,
          makingChargeType: MakingChargeType.FIXED,
          stoneValue: parts.diamond + parts.stone + parts.other,
          discount: amounts.discount,
          taxableSubtotal: amounts.taxable,
          gstRate: `${price.gst_rate}%`,
          gstAmount: amounts.gst,
          roundingAmount,
          finalPayableTotal: amounts.total,
        },
        validTill: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      },
    };
  }

  /**
   * Cashier: Record Counter Receipt / EMI Collection
   */
  async recordReceipt(dto: CollectReceiptDto, cashierName: string = 'Cashier Desk') {
    const receiptNo = `RCT-${Date.now().toString().slice(-6)}`;

    return {
      success: true,
      message: 'Payment receipt generated successfully',
      data: {
        receiptNo,
        timestamp: new Date().toISOString(),
        cashier: cashierName,
        customer: {
          name: dto.customer_name,
          phone: normalizePhone(dto.customer_phone),
        },
        payment: {
          amount: dto.amount,
          amountFormatted: `₹${dto.amount.toLocaleString('en-IN')}`,
          mode: dto.payment_mode,
          type: dto.payment_type,
          reference: dto.scheme_or_invoice_ref || 'GENERAL-COUNTER',
          transactionRef: dto.transaction_ref || `TXN-${Math.floor(100000 + Math.random() * 900000)}`,
          status: 'SUCCESS',
        },
      },
    };
  }

  /**
   * Helper: Calculate Indian Financial Year (1 April - 31 March)
   * If today is Nov 2026, current FY is 2026 (1 Apr 2026 to 31 Mar 2027)
   */
  public getFinancialYearBounds(fyStartYear?: number) {
    const now = new Date();
    let startYear = fyStartYear;

    if (!startYear) {
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth(); // 0 = Jan, 3 = Apr
      startYear = currentMonth >= 3 ? currentYear : currentYear - 1;
    }

    const startDate = new Date(startYear, 3, 1, 0, 0, 0, 0); // 1st April
    const endDate = new Date(startYear + 1, 2, 31, 23, 59, 59, 999); // 31st March next year
    const fyLabel = `FY ${startYear}-${String(startYear + 1).slice(-2)}`;

    return { startDate, endDate, startYear, fyLabel };
  }

  /**
   * Manager / Admin: Comprehensive Scheme Management & Collection Reports
   * Supports Indian Financial Year (1 April - 31 March) & branch/employee breakdowns
   */
  async getManagerReports(
    user: { userId: string; role: Role },
    options: { branchId?: string; fyYear?: number; month?: number },
  ) {
    const { startDate, endDate, fyLabel } = this.getFinancialYearBounds(options.fyYear);

    // Branch Authorization Check
    let branchFilterId = options.branchId;

    if (user.role === Role.MANAGER) {
      // Find manager's assigned branch(es)
      const assignments = await this.prisma.employeeBranch.findMany({
        where: { employee_id: user.userId, status: AssignmentStatus.ACTIVE },
      });
      const authorizedBranchIds = assignments.map((a) => a.branch_id);

      if (authorizedBranchIds.length === 0) {
        throw new ForbiddenException('Manager has no active branch assignments');
      }

      if (branchFilterId && !authorizedBranchIds.includes(branchFilterId)) {
        throw new ForbiddenException('Access denied to unauthorized branch data');
      }

      // Default to manager's primary branch if not specified
      if (!branchFilterId) {
        branchFilterId = authorizedBranchIds[0];
      }
    }

    // Build query filters for Scheme Payments
    const paymentWhere: any = {
      payment_status: PaymentStatus.SUCCESSFUL,
      paid_at: { gte: startDate, lte: endDate },
    };
    if (branchFilterId) {
      paymentWhere.branch_id = branchFilterId;
    }

    // Build query filters for Schemes
    const schemeWhere: any = {
      created_at: { gte: startDate, lte: endDate },
    };
    if (branchFilterId) {
      schemeWhere.branch_id = branchFilterId;
    }

    // Parallel fetch of schemes, payments, branches, and staff
    const [schemes, payments, branches, staffMembers] = await Promise.all([
      this.prisma.scheme.findMany({
        where: schemeWhere,
        include: {
          customer: true,
          branch: true,
          opened_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      }),
      this.prisma.schemePayment.findMany({
        where: paymentWhere,
        include: {
          branch: true,
          recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      }),
      this.prisma.branch.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, name: true, code: true, city: true },
      }),
      this.prisma.user.findMany({
        where: {
          role: { in: [Role.SALES_EXECUTIVE, Role.CASHIER, Role.MANAGER] },
        },
        select: { id: true, name: true, employee_code: true, role: true },
      }),
    ]);

    // 1. Overall Scheme & Collection Totals
    const totalSchemesOpened = schemes.length;
    const selfEnrollmentCount = schemes.filter(
      (s) => s.opening_source === SchemeOpeningSource.SELF_ENROLLMENT,
    ).length;
    const salesExecutiveCount = totalSchemesOpened - selfEnrollmentCount;

    const totalCollectedINR = payments.reduce((sum, p) => sum + p.amount, 0);
    const totalGoldGramsAccumulated = Number(
      payments.reduce((sum, p) => sum + p.gold_weight_credited_gm, 0).toFixed(3),
    );
    const uniqueCustomers = new Set(schemes.map((s) => s.customer_id)).size;

    const cancelledSchemes = schemes.filter((s) => s.status === 'CANCELLED');
    const cancellationRequestedSchemes = schemes.filter((s) => s.status === 'CANCELLATION_REQUESTED');
    const completedAndMaturedSchemes = schemes.filter((s) => s.status === 'COMPLETED' || s.status === 'MATURED');
    const activeNonCancelledSchemes = schemes.filter(
      (s) => s.status !== 'CANCELLED' && s.status !== 'CANCELLATION_REQUESTED',
    );
    const bonusLiabilityINR = activeNonCancelledSchemes.reduce(
      (sum, s) => sum + Math.round(s.monthly_installment * 0.8),
      0,
    );
    const bonusCreditedINR = schemes.reduce((sum, s) => sum + (s.bonus_credited_amount || 0), 0);
    const principalRefundLiabilityINR = [...cancelledSchemes, ...cancellationRequestedSchemes].reduce(
      (sum, s) => sum + (s.refund_eligible_amount ?? s.total_amount_paid),
      0,
    );

    // 2. 12-Month Indian Financial Year Collection Breakdown (Apr - Mar)
    const monthNames = [
      'April', 'May', 'June', 'July', 'August', 'September',
      'October', 'November', 'December', 'January', 'February', 'March',
    ];
    // Map calendar month to FY index: Apr (3) -> 0 ... Dec (11) -> 8, Jan (0) -> 9, Feb (1) -> 10, Mar (2) -> 11
    const monthlyCollection = monthNames.map((name, index) => {
      const calendarMonth = (index + 3) % 12;
      const monthPayments = payments.filter((p) => p.paid_at.getMonth() === calendarMonth);
      const amount = monthPayments.reduce((sum, p) => sum + p.amount, 0);
      const goldWeight = Number(monthPayments.reduce((sum, p) => sum + p.gold_weight_credited_gm, 0).toFixed(3));
      const count = monthPayments.length;

      return {
        month: name,
        monthIndex: index + 1,
        totalAmountINR: amount,
        totalGoldWeightGm: goldWeight,
        receiptCount: count,
      };
    });

    // 3. Branch-wise Performance Breakdown
    const branchPerformance = branches.map((b) => {
      const bSchemes = schemes.filter((s) => s.branch_id === b.id);
      const bPayments = payments.filter((p) => p.branch_id === b.id);

      const bTotalAmount = bPayments.reduce((sum, p) => sum + p.amount, 0);
      const bTotalGold = Number(bPayments.reduce((sum, p) => sum + p.gold_weight_credited_gm, 0).toFixed(3));
      const bSelfEnroll = bSchemes.filter((s) => s.opening_source === SchemeOpeningSource.SELF_ENROLLMENT).length;
      const bSalesExec = bSchemes.length - bSelfEnroll;

      return {
        branchId: b.id,
        branchName: b.name,
        branchCode: b.code,
        city: b.city,
        totalSchemes: bSchemes.length,
        selfEnrollmentSchemes: bSelfEnroll,
        salesAssistedSchemes: bSalesExec,
        totalCollectionINR: bTotalAmount,
        totalGoldWeightGm: bTotalGold,
        totalReceipts: bPayments.length,
      };
    });

    // 4. Sales-Executive-wise Scheme Opening Performance
    const salesStaff = staffMembers.filter((s) => s.role === Role.SALES_EXECUTIVE);
    const salesPerformance = salesStaff.map((staff) => {
      const staffSchemes = schemes.filter((s) => s.opened_by_employee_id === staff.id);
      const initialCollection = staffSchemes.reduce((sum, s) => sum + s.monthly_installment, 0);

      return {
        employeeId: staff.id,
        name: staff.name,
        employeeCode: staff.employee_code || 'STAFF',
        schemesOpened: staffSchemes.length,
        totalFirstInstallmentValue: initialCollection,
      };
    });

    // Also add Self Enrollment row
    salesPerformance.unshift({
      employeeId: 'self-enrollment',
      name: 'Self Enrolled (Online App)',
      employeeCode: 'SELF / ONLINE',
      schemesOpened: selfEnrollmentCount,
      totalFirstInstallmentValue: schemes
        .filter((s) => s.opening_source === SchemeOpeningSource.SELF_ENROLLMENT)
        .reduce((sum, s) => sum + s.monthly_installment, 0),
    });

    // 5. Cashier-wise Payment Collection Performance
    const cashierStaff = staffMembers.filter((s) => s.role === Role.CASHIER);
    const cashierPerformance = cashierStaff.map((cashier) => {
      const cashierPayments = payments.filter((p) => p.recorded_by_employee_id === cashier.id);
      const collectedAmount = cashierPayments.reduce((sum, p) => sum + p.amount, 0);
      const goldWeight = Number(cashierPayments.reduce((sum, p) => sum + p.gold_weight_credited_gm, 0).toFixed(3));

      return {
        employeeId: cashier.id,
        name: cashier.name,
        employeeCode: cashier.employee_code || 'STAFF',
        receiptsCount: cashierPayments.length,
        totalCollectionINR: collectedAmount,
        totalGoldWeightGm: goldWeight,
      };
    });

    // Also add Online Razorpay row at top of collection report
    const onlinePayments = payments.filter((p) => !p.recorded_by_employee_id);
    cashierPerformance.unshift({
      employeeId: 'online-razorpay',
      name: 'Online Customer App (Razorpay)',
      employeeCode: 'RAZORPAY',
      receiptsCount: onlinePayments.length,
      totalCollectionINR: onlinePayments.reduce((sum, p) => sum + p.amount, 0),
      totalGoldWeightGm: Number(onlinePayments.reduce((sum, p) => sum + p.gold_weight_credited_gm, 0).toFixed(3)),
    });

    return {
      success: true,
      data: {
        financialYear: fyLabel,
        period: {
          startDate,
          endDate,
        },
        selectedBranchId: branchFilterId || 'ALL_BRANCHES',
        summary: {
          totalSchemesOpened,
          selfEnrollmentCount,
          salesExecutiveAssistedCount: salesExecutiveCount,
          totalCollectedINR,
          totalCollectedFormatted: `₹${(totalCollectedINR / 100000).toFixed(2)} Lakhs`,
          totalGoldGramsAccumulated,
          uniquePatronsCount: uniqueCustomers,
          totalPaymentReceipts: payments.length,
          bonusLiabilityINR,
          bonusCreditedINR,
          cancelledSchemesCount: cancelledSchemes.length,
          cancellationRequestedCount: cancellationRequestedSchemes.length,
          completedAndMaturedCount: completedAndMaturedSchemes.length,
          principalRefundLiabilityINR,
        },
        monthlyCollection,
        branchPerformance,
        salesExecutivePerformance: salesPerformance,
        cashierPerformance,
      },
    };
  }

  /**
   * Manager / Admin: Store Performance Dashboard (branch-scoped for Manager)
   */
  async getManagerDashboard(user?: { userId: string; role: Role }) {
    const authorizedBranchIds = user
      ? await getAuthorizedBranchIds(this.prisma, user)
      : null;

    const branchFilter = authorizedBranchIds ? { id: { in: authorizedBranchIds } } : {};
    const schemeFilter = authorizedBranchIds ? { branch_id: { in: authorizedBranchIds } } : {};

    const [totalProducts, activeRates, branches, recentUsers, activeSchemesCount, totalSchemePayments] =
      await Promise.all([
        this.prisma.product.count({ where: { is_deleted: false } }),
        this.prisma.metalRate.findMany({
          where: { is_active: true },
          select: { material: true, purity: true, rate: true, unit: true, effective_from: true },
        }),
        this.prisma.branch.findMany({
          where: { status: 'ACTIVE', ...branchFilter },
          select: { id: true, name: true, code: true, city: true },
        }),
        this.prisma.user.findMany({
          where: {
            status: 'ACTIVE',
            ...(authorizedBranchIds
              ? {
                  branchAssignments: {
                    some: { branch_id: { in: authorizedBranchIds }, status: AssignmentStatus.ACTIVE },
                  },
                }
              : {}),
          },
          select: { id: true, name: true, email: true, role: true, mobile: true, employee_code: true },
        }),
        this.prisma.scheme.count({ where: { status: 'ACTIVE', ...schemeFilter } }),
        this.prisma.schemePayment.aggregate({
          where: { payment_status: PaymentStatus.SUCCESSFUL, ...schemeFilter },
          _sum: { amount: true, gold_weight_credited_gm: true },
          _count: true,
        }),
      ]);

    const totalSchemeCollection = totalSchemePayments._sum.amount || 0;
    const totalSchemeGoldGrams = Number((totalSchemePayments._sum.gold_weight_credited_gm || 0).toFixed(3));

    return {
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        metrics: {
          activeSchemes: activeSchemesCount,
          totalSchemeCollectionINR: totalSchemeCollection,
          totalSchemeCollectionFormatted: `₹${(totalSchemeCollection / 100000).toFixed(2)} Lakhs`,
          totalSchemeGoldWeightGm: totalSchemeGoldGrams,
          totalReceiptsCount: totalSchemePayments._count,
          totalInventoryItems: totalProducts,
        },
        liveRates: activeRates,
        branches,
        activeStaffRoster: recentUsers,
        alerts: [
          {
            id: 'alt-1',
            type: 'INFO',
            title: '22K Gold Bullion Rate',
            desc: 'Applicable rate for Suvarna Samruddhi installment gold weight calculation.',
          },
          {
            id: 'alt-2',
            type: 'ACTION',
            title: 'Scheme Installments',
            desc: `${activeSchemesCount} active Suvarna Samruddhi schemes enrolled across branches.`,
          },
        ],
      },
    };
  }
}
