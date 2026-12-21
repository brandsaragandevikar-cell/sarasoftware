import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import {
  DeletionRequestStatus,
  RegistrationSource,
  Role,
  SpecialPermissionType,
  Status,
  PaymentStatus,
  InvoiceStatus,
} from '@prisma/client';
import {
  getPhoneLookupVariants,
  INVALID_MOBILE_MESSAGE,
  isValidIndianMobile,
  normalizePhone,
} from '../common/utils/phone.util';
import {
  formatIsoDateOnly,
  resolveCustomerProfileDetails,
} from '../common/utils/tax-id.util';
import { getAuthorizedBranchIds, isGlobalAdmin } from '../common/utils/branch-access.util';
import { PermissionsService } from '../permissions/permissions.service';
import {
  CreateCustomerDto,
  CustomerQueryDto,
  RequestCustomerDeletionDto,
  ReviewDeletionRequestDto,
  UpdateCustomerByAdminDto,
  UpdateCustomerDetailsDto,
} from './dto/create-customer.dto';
import { listPart } from '../common/utils/list-part.util';
import { applyTop, buildTableQuery, orderByOf, parseSort, parseTableFilters, type TableFilter } from '../common/utils/table-query.util';
import { CUSTOMER_SEARCH, CUSTOMER_TABLE, CUSTOMER_TABLE_WITH_STATS, isStat } from './customer-table';
import { customerSummary, statsPage, statsTotals, type StatsAsk } from './customer-stats';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly permissionsService?: PermissionsService,
  ) {}

  private get perms() {
    return this.permissionsService ?? new PermissionsService(this.prisma);
  }

  private formatCustomerSummaryFields(customer: {
    date_of_birth?: Date | null;
    marital_status?: string | null;
    anniversary_date?: Date | null;
    pan_number?: string | null;
    has_gst?: boolean | null;
    gst_number?: string | null;
    registration_completed?: boolean | null;
  }) {
    return {
      dateOfBirth: formatIsoDateOnly(customer.date_of_birth),
      maritalStatus: customer.marital_status ?? null,
      anniversaryDate: formatIsoDateOnly(customer.anniversary_date),
      panNumber: customer.pan_number ?? null,
      hasGst: Boolean(customer.has_gst),
      gstNumber: customer.gst_number ?? null,
      registrationCompleted: Boolean(customer.registration_completed),
    };
  }

  /**
   * Cross-branch patron lookup by mobile number (used by Staff to prevent duplicates).
   */
  async lookupByPhone(rawPhone: string) {
    const clean = (rawPhone || '').trim();
    if (!clean || clean.replace(/[^0-9]/g, '').length < 6) {
      throw new BadRequestException('Please enter a valid mobile number to search');
    }

    const variants = getPhoneLookupVariants(clean);
    const customer = await this.prisma.customer.findFirst({
      where: {
        OR: variants.map((phone) => ({ phone })),
      },
      include: {
        preferred_branch: { select: { id: true, code: true, name: true, city: true } },
        created_by_employee: { select: { id: true, name: true, employee_code: true } },
        _count: {
          select: { schemes: true, invoices: true },
        },
      },
    });

    if (!customer) {
      return {
        success: true,
        found: false,
        normalizedPhone: normalizePhone(clean),
        data: null,
      };
    }

    return {
      success: true,
      found: true,
      normalizedPhone: customer.phone,
      data: {
        id: customer.id,
        phone: customer.phone,
        fullName: customer.full_name || 'SARA Royal Patron',
        email: customer.email,
        city: customer.city,
        address: customer.address,
        pincode: customer.pincode,
        ...this.formatCustomerSummaryFields(customer),
        membershipTier: customer.membership_tier,
        isPhoneVerified: customer.is_phone_verified,
        hasPinSet: Boolean(customer.pin_hash),
        registrationSource: customer.registration_source,
        preferredBranch: customer.preferred_branch,
        createdByEmployee: customer.created_by_employee,
        schemesCount: customer._count.schemes,
        invoicesCount: customer._count.invoices,
        status: customer.status,
        createdAt: customer.created_at,
      },
    };
  }

  /**
   * Instant customer registration by Manager / Sales Executive / Admin.
   * Reuses existing Customer if phone already exists without overwriting verified MPIN/profile.
   */
  async createOrLinkByStaff(
    actor: { userId: string; role: string },
    dto: CreateCustomerDto,
  ) {
    await this.perms.assertSalesExecutivePermission(
      actor,
      SpecialPermissionType.SPECIAL_DAY_BILLING,
      'Creating customer records',
    );

    if (!isValidIndianMobile(dto.phone)) {
      throw new BadRequestException(INVALID_MOBILE_MESSAGE);
    }
    const normalizedPhone = normalizePhone(dto.phone);

    const variants = getPhoneLookupVariants(dto.phone);
    const existing = await this.prisma.customer.findFirst({
      where: { OR: variants.map((phone) => ({ phone })) },
      include: {
        preferred_branch: { select: { id: true, code: true, name: true, city: true } },
      },
    });

    if (existing) {
      // Only fill missing default name if staff supplied a real name and existing profile was generic
      let resolvedCustomer = existing;
      const hasGenericName = !existing.full_name || existing.full_name === 'SARA Royal Patron' || existing.full_name === 'Walk-in Patron';
      if (hasGenericName && dto.full_name?.trim()) {
        resolvedCustomer = await this.prisma.customer.update({
          where: { id: existing.id },
          data: {
            full_name: dto.full_name.trim(),
            ...(!existing.email && dto.email?.trim() ? { email: dto.email.trim().toLowerCase() } : {}),
            ...(!existing.city && dto.city?.trim() ? { city: dto.city.trim() } : {}),
            ...(!existing.address && dto.address?.trim() ? { address: dto.address.trim() } : {}),
          },
          include: {
            preferred_branch: { select: { id: true, code: true, name: true, city: true } },
          },
        });
      }

      return {
        success: true,
        alreadyExists: true,
        message: `Existing customer found (${resolvedCustomer.phone}) and linked without overwriting account credentials.`,
        data: {
          id: resolvedCustomer.id,
          phone: resolvedCustomer.phone,
          fullName: resolvedCustomer.full_name || 'SARA Royal Patron',
          email: resolvedCustomer.email,
          city: resolvedCustomer.city,
          address: resolvedCustomer.address,
          pincode: resolvedCustomer.pincode,
          ...this.formatCustomerSummaryFields(resolvedCustomer),
          membershipTier: resolvedCustomer.membership_tier,
          isPhoneVerified: resolvedCustomer.is_phone_verified,
          hasPinSet: Boolean(resolvedCustomer.pin_hash),
          registrationSource: resolvedCustomer.registration_source,
          preferredBranch: resolvedCustomer.preferred_branch,
          status: resolvedCustomer.status,
          createdAt: resolvedCustomer.created_at,
        },
      };
    }

    let preferredBranchId = dto.preferred_branch_id?.trim() || null;
    if (!isGlobalAdmin(actor.role)) {
      const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      if (preferredBranchId && authorizedBranchIds && !authorizedBranchIds.includes(preferredBranchId)) {
        preferredBranchId = authorizedBranchIds[0];
      } else if (!preferredBranchId && authorizedBranchIds) {
        preferredBranchId = authorizedBranchIds[0];
      }
    } else if (preferredBranchId) {
      const branch = await this.prisma.branch.findUnique({ where: { id: preferredBranchId } });
      if (!branch || branch.status !== Status.ACTIVE) {
        throw new BadRequestException('Selected preferred branch is invalid or inactive');
      }
    }

    const registrationSource = isGlobalAdmin(actor.role)
      ? RegistrationSource.ADMIN_PANEL
      : RegistrationSource.STAFF_ASSISTED;

    const detailFields = resolveCustomerProfileDetails(dto);

    const created = await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          phone: normalizedPhone,
          full_name: dto.full_name.trim(),
          ...detailFields,
          preferred_branch_id: preferredBranchId,
          registration_source: registrationSource,
          created_by_employee_id: actor.userId,
          membership_tier: 'SARA Privilege Member',
          status: Status.ACTIVE,
        },
        include: {
          preferred_branch: { select: { id: true, code: true, name: true, city: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'CUSTOMER_CREATED_BY_STAFF',
          record_type: 'Customer',
          record_id: customer.id,
          new_values: {
            phone: customer.phone,
            fullName: customer.full_name,
            registrationSource,
            preferredBranchId,
          },
          reason: `Customer registered by ${actor.role}`,
        },
      });

      return customer;
    });

    return {
      success: true,
      alreadyExists: false,
      message: `Customer ${created.full_name} registered successfully.`,
      data: {
        id: created.id,
        phone: created.phone,
        fullName: created.full_name,
        email: created.email,
        city: created.city,
        address: created.address,
        pincode: created.pincode,
        ...this.formatCustomerSummaryFields(created),
        membershipTier: created.membership_tier,
        isPhoneVerified: created.is_phone_verified,
        hasPinSet: Boolean(created.pin_hash),
        registrationSource: created.registration_source,
        preferredBranch: created.preferred_branch,
        status: created.status,
        createdAt: created.created_at,
      },
    };
  }

  /**
   * What the Customers table of the CMS asked for: the customers the search and filters on the customer's own
   * details find (`where`), and, when a total is sorted or filtered, what the database must work out (`stats`).
   */
  private async adminTableAsk(query: CustomerQueryDto) {
    const filters = parseTableFilters(query.filters, CUSTOMER_TABLE_WITH_STATS);
    const own: Record<string, TableFilter> = {};
    const numbers: StatsAsk['numbers'] = {};
    const top: StatsAsk['top'] = [];
    for (const [id, filter] of Object.entries(filters)) {
      if (!isStat(id)) own[id] = filter;
      else if (filter.kind === 'number') numbers[id] = { min: filter.min, max: filter.max };
      else if (filter.kind === 'top') top.push({ id, direction: filter.direction, count: filter.count });
      // "empty" and "filled" mean nothing for a total
    }
    const sort = parseSort(query.sort, CUSTOMER_TABLE_WITH_STATS);

    const scope: any = {};
    if (query.registrationSource) scope.registration_source = query.registrationSource;
    if (query.branchId) {
      scope.OR = [
        { preferred_branch_id: query.branchId },
        { schemes: { some: { branch_id: query.branchId } } },
        { invoices: { some: { branch_id: query.branchId } } },
      ];
    }
    const tableQuery = buildTableQuery({ spec: CUSTOMER_TABLE, filters: own, search: query.search, searchBy: CUSTOMER_SEARCH, base: scope });
    const where = await applyTop(this.prisma.customer, CUSTOMER_TABLE, tableQuery);

    const needsStats = Boolean((sort && isStat(sort.id)) || Object.keys(numbers).length || top.length);
    if (!needsStats) return { where, stats: null };
    // Only the customers that the other filters found; all of them when nothing else limits
    const limits = Object.keys(where).length > 0;
    const ids = limits ? (await this.prisma.customer.findMany({ where, select: { id: true } })).map((c) => c.id) : null;
    return {
      where,
      stats: { ids, numbers, top, sort: sort && isStat(sort.id) ? { id: sort.id, desc: sort.desc } : null } satisfies StatsAsk,
    };
  }

  /** How many customers the table found and what the columns of bills and Gold SIP add up to */
  async adminCustomerTotals(query: CustomerQueryDto) {
    const ask = await this.adminTableAsk(query);
    const stats = ask.stats ?? {
      numbers: {},
      top: [],
      ids: Object.keys(ask.where).length > 0 ? (await this.prisma.customer.findMany({ where: ask.where, select: { id: true } })).map((c) => c.id) : null,
    };
    return { success: true, ...(await statsTotals(this.prisma, stats)) };
  }

  /** Every value of a choice column of the Customers table, with how many customers have it */
  async adminCustomerChoices(column: string) {
    if (column === 'city') {
      const rows = await this.prisma.customer.groupBy({ by: ['city'], where: { city: { not: null } }, _count: { _all: true } });
      return { success: true, data: rows.flatMap((r) => (r.city ? [{ value: r.city, count: r._count._all }] : [])) };
    }
    if (column === 'source') {
      const rows = await this.prisma.customer.groupBy({ by: ['registration_source'], _count: { _all: true } });
      const label: Record<string, string> = { SELF_APP: 'Mobile App Self', STAFF_ASSISTED: 'Store Staff Created', ADMIN_PANEL: 'Admin Created' };
      return { success: true, data: rows.map((r) => ({ value: label[r.registration_source] ?? r.registration_source, count: r._count._all })) };
    }
    if (column === 'branches') {
      // A customer counts under every branch they prefer, bought in or joined a Gold SIP in (cancelled bills left out)
      const rows = await this.prisma.$queryRaw<Array<{ value: string; count: bigint }>>(Prisma.sql`
        SELECT b.code AS value, count(DISTINCT u.customer_id) AS count
        FROM (
          SELECT id AS customer_id, preferred_branch_id AS branch_id FROM "Customer" WHERE preferred_branch_id IS NOT NULL
          UNION SELECT customer_id, branch_id FROM "JewelleryInvoice" WHERE status <> 'CANCELLED'
          UNION SELECT customer_id, branch_id FROM "Scheme"
        ) u JOIN "Branch" b ON b.id = u.branch_id
        GROUP BY b.code ORDER BY b.code`);
      return { success: true, data: rows.map((r) => ({ value: r.value, count: Number(r.count) })) };
    }
    throw new BadRequestException('Unknown column');
  }

  /** The cards above the Customers table */
  async adminCustomerSummary(query: CustomerQueryDto) {
    const scope: any = {};
    if (query.registrationSource) scope.registration_source = query.registrationSource;
    if (query.branchId) {
      scope.OR = [
        { preferred_branch_id: query.branchId },
        { schemes: { some: { branch_id: query.branchId } } },
        { invoices: { some: { branch_id: query.branchId } } },
      ];
    }
    const ids = Object.keys(scope).length > 0 ? (await this.prisma.customer.findMany({ where: scope, select: { id: true } })).map((c) => c.id) : null;
    return { success: true, ...(await customerSummary(this.prisma, ids)) };
  }

  /**
   * Super Admin & Admin: List all customers across all branches with cross-branch spend metrics.
   */
  async findAllAdmin(query: CustomerQueryDto) {
    const { limit, offset } = listPart(query, { limit: 100, max: 100000 });
    const ask = await this.adminTableAsk(query);
    const include = {
      preferred_branch: { select: { id: true, code: true, name: true, city: true } },
      created_by_employee: { select: { id: true, name: true, employee_code: true } },
      invoices: {
        where: { status: { not: InvoiceStatus.CANCELLED } },
        select: {
          id: true,
          branch_id: true,
          total_amount: true,
          amount_paid: true,
          total_gold_weight_gm: true,
          purchased_at: true,
          branch: { select: { id: true, code: true, name: true } },
        },
      },
      schemes: {
        select: {
          id: true,
          branch_id: true,
          total_amount_paid: true,
          status: true,
          branch: { select: { id: true, code: true, name: true } },
        },
      },
    } satisfies Prisma.CustomerInclude;
    const fetchRows = (args: { where: any; take?: number; skip?: number; orderBy?: any }) => this.prisma.customer.findMany({ ...args, include });

    let total: number;
    let customers: Awaited<ReturnType<typeof fetchRows>>;
    if (ask.stats) {
      // Sorted or filtered by a total (Total Buying, Bills ...): the database adds the bills up for every customer first
      const found = await statsPage(this.prisma, ask.stats, limit, offset);
      total = found.total;
      const rows = await fetchRows({ where: { id: { in: found.ids } } });
      const byId = new Map(rows.map((r) => [r.id, r]));
      customers = found.ids.flatMap((id) => { const row = byId.get(id); return row ? [row] : []; });
    } else {
      [total, customers] = await Promise.all([
        this.prisma.customer.count({ where: ask.where }),
        fetchRows({
          where: ask.where,
          take: limit,
          skip: offset,
          orderBy: orderByOf(CUSTOMER_TABLE, parseSort(query.sort, CUSTOMER_TABLE), [{ created_at: 'desc' }, { id: 'asc' }]),
        }),
      ]);
    }

    const data = customers.map((c) => {
      const branchMap = new Map<string, { id: string; code: string; name: string }>();
      if (c.preferred_branch) {
        branchMap.set(c.preferred_branch.id, {
          id: c.preferred_branch.id,
          code: c.preferred_branch.code,
          name: c.preferred_branch.name,
        });
      }
      c.invoices.forEach((inv) => {
        if (inv.branch) branchMap.set(inv.branch.id, inv.branch);
      });
      c.schemes.forEach((sch) => {
        if (sch.branch) branchMap.set(sch.branch.id, sch.branch);
      });

      const totalSpentINR = c.invoices.reduce((sum, inv) => sum + (inv.total_amount ?? 0), 0);
      const totalGoldBoughtGm = Number(
        c.invoices.reduce((sum, inv) => sum + (inv.total_gold_weight_gm ?? 0), 0).toFixed(3),
      );
      const totalSchemePaidINR = c.schemes.reduce((sum, s) => sum + (s.total_amount_paid ?? 0), 0);

      return {
        id: c.id,
        phone: c.phone,
        fullName: c.full_name || 'SARA Royal Patron',
        email: c.email,
        city: c.city,
        address: c.address,
        pincode: c.pincode,
        ...this.formatCustomerSummaryFields(c),
        membershipTier: c.membership_tier,
        isPhoneVerified: c.is_phone_verified,
        hasPinSet: Boolean(c.pin_hash),
        registrationSource: c.registration_source,
        preferredBranch: c.preferred_branch,
        createdByEmployee: c.created_by_employee,
        status: c.status,
        createdAt: c.created_at,
        stats: {
          invoicesCount: c.invoices.length,
          totalSpentINR,
          totalGoldBoughtGm,
          schemesCount: c.schemes.length,
          totalSchemePaidINR,
          branchesVisited: Array.from(branchMap.values()),
        },
      };
    });

    return {
      success: true,
      total,
      data,
    };
  }

  /**
   * Super Admin & Admin: Full Cross-Branch 360° Customer Buying & Scheme History.
   */
  async getCustomerCrossBranchHistory(customerId: string, branchId?: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        preferred_branch: { select: { id: true, code: true, name: true, city: true } },
        created_by_employee: { select: { id: true, name: true, employee_code: true, role: true } },
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer with ID ${customerId} not found`);
    }

    const invoiceWhere: any = { customer_id: customerId };
    const schemeWhere: any = { customer_id: customerId };
    if (branchId) {
      invoiceWhere.branch_id = branchId;
      schemeWhere.branch_id = branchId;
    }

    const [invoices, schemes, allInvoicesForBreakdown, allSchemesForBreakdown] = await Promise.all([
      this.prisma.jewelleryInvoice.findMany({
        where: invoiceWhere,
        orderBy: { purchased_at: 'desc' },
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
          sales_executive: { select: { id: true, name: true, employee_code: true } },
          cashier: { select: { id: true, name: true, employee_code: true } },
          scheme: { select: { id: true, scheme_number: true } },
          items: true,
          payments: {
            orderBy: { paid_at: 'asc' },
            include: {
              recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
            },
          },
        },
      }),
      this.prisma.scheme.findMany({
        where: schemeWhere,
        orderBy: { created_at: 'desc' },
        include: {
          branch: { select: { id: true, code: true, name: true, city: true } },
          scheme_type: { select: { name: true, code: true } },
          opened_by_employee: { select: { id: true, name: true, employee_code: true } },
          payments: {
            where: { payment_status: PaymentStatus.SUCCESSFUL },
            orderBy: { installment_number: 'asc' },
          },
        },
      }),
      this.prisma.jewelleryInvoice.findMany({
        where: { customer_id: customerId, status: { not: InvoiceStatus.CANCELLED } },
        include: { branch: { select: { id: true, code: true, name: true, city: true } } },
      }),
      this.prisma.scheme.findMany({
        where: { customer_id: customerId },
        include: { branch: { select: { id: true, code: true, name: true, city: true } } },
      }),
    ]);

    // Branch-by-branch breakdown across ALL branches the customer interacted with
    const breakdownMap = new Map<
      string,
      {
        branchId: string;
        branchCode: string;
        branchName: string;
        city: string | null;
        invoicesCount: number;
        totalSpentINR: number;
        totalPaidINR: number;
        totalGoldBoughtGm: number;
        schemesCount: number;
        totalSchemePaidINR: number;
      }
    >();

    const ensureBranch = (branch: { id: string; code: string; name: string; city: string | null }) => {
      if (!breakdownMap.has(branch.id)) {
        breakdownMap.set(branch.id, {
          branchId: branch.id,
          branchCode: branch.code,
          branchName: branch.name,
          city: branch.city,
          invoicesCount: 0,
          totalSpentINR: 0,
          totalPaidINR: 0,
          totalGoldBoughtGm: 0,
          schemesCount: 0,
          totalSchemePaidINR: 0,
        });
      }
      return breakdownMap.get(branch.id)!;
    };

    allInvoicesForBreakdown.forEach((inv) => {
      if (!inv.branch) return;
      const entry = ensureBranch(inv.branch);
      entry.invoicesCount += 1;
      entry.totalSpentINR += inv.total_amount ?? 0;
      entry.totalPaidINR += inv.amount_paid ?? 0;
      entry.totalGoldBoughtGm = Number(
        (entry.totalGoldBoughtGm + (inv.total_gold_weight_gm ?? 0)).toFixed(3),
      );
    });

    allSchemesForBreakdown.forEach((sch) => {
      if (!sch.branch) return;
      const entry = ensureBranch(sch.branch);
      entry.schemesCount += 1;
      entry.totalSchemePaidINR += sch.total_amount_paid ?? 0;
    });

    const activeInvoices = invoices.filter((i) => i.status !== InvoiceStatus.CANCELLED);

    return {
      success: true,
      data: {
        customer: {
          id: customer.id,
          phone: customer.phone,
          fullName: customer.full_name || 'SARA Royal Patron',
          email: customer.email,
          city: customer.city,
          address: customer.address,
          pincode: customer.pincode,
          ...this.formatCustomerSummaryFields(customer),
          membershipTier: customer.membership_tier,
          isPhoneVerified: customer.is_phone_verified,
          hasPinSet: Boolean(customer.pin_hash),
          registrationSource: customer.registration_source,
          preferredBranch: customer.preferred_branch,
          createdByEmployee: customer.created_by_employee,
          status: customer.status,
          createdAt: customer.created_at,
        },
        summary: {
          selectedBranchId: branchId || 'ALL_BRANCHES',
          totalInvoices: activeInvoices.length,
          totalSpentINR: activeInvoices.reduce((sum, i) => sum + i.total_amount, 0),
          totalPaidINR: activeInvoices.reduce((sum, i) => sum + i.amount_paid, 0),
          totalBalanceDueINR: activeInvoices.reduce((sum, i) => sum + i.balance_due, 0),
          totalGoldBoughtGm: Number(
            activeInvoices.reduce((sum, i) => sum + i.total_gold_weight_gm, 0).toFixed(3),
          ),
          branchesVisitedCount: breakdownMap.size,
          schemesCount: schemes.length,
          totalSchemePaidINR: schemes.reduce((sum, s) => sum + s.total_amount_paid, 0),
          totalSchemeGoldGm: Number(
            schemes.reduce((sum, s) => sum + s.total_gold_weight_gm, 0).toFixed(3),
          ),
        },
        branchBreakdown: Array.from(breakdownMap.values()),
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoice_number,
          purchasedAt: inv.purchased_at,
          status: inv.status,
          branch: inv.branch,
          salesExecutive: inv.sales_executive,
          cashier: inv.cashier,
          redeemedScheme: inv.scheme,
          schemeRedeemedAmount: inv.scheme_redeemed_amount,
          subtotal: inv.subtotal,
          makingChargesTotal: inv.making_charges_total,
          stoneChargesTotal: inv.stone_charges_total,
          discountAmount: inv.discount_amount,
          gstAmount: inv.gst_amount,
          totalAmount: inv.total_amount,
          amountPaid: inv.amount_paid,
          balanceDue: inv.balance_due,
          totalGoldWeightGm: inv.total_gold_weight_gm,
          remarks: inv.remarks,
          items: inv.items,
          payments: inv.payments.map((p) => ({
            id: p.id,
            receiptNumber: p.receipt_number,
            amount: p.amount,
            paymentMode: p.payment_mode,
            transactionRef: p.transaction_reference,
            paidAt: p.paid_at,
            recordedBy: p.recorded_by_employee?.name || 'Counter',
          })),
        })),
        schemes: schemes.map((s) => ({
          id: s.id,
          schemeNumber: s.scheme_number,
          schemeName: s.scheme_type?.name || 'Gold SIP Scheme',
          status: s.status,
          monthlyInstallment: s.monthly_installment,
          totalInstallmentsPaid: s.total_installments_paid,
          totalAmountPaid: s.total_amount_paid,
          totalGoldWeightGm: Number((s.total_gold_weight_gm ?? 0).toFixed(3)),
          openingSource: s.opening_source,
          openedByEmployee: s.opened_by_employee,
          branch: s.branch,
          createdAt: s.created_at,
        })),
      },
    };
  }

  async updateCustomerByAdmin(
    actor: { userId: string; role: string },
    customerId: string,
    dto: UpdateCustomerByAdminDto,
  ) {
    const existing = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!existing) {
      throw new NotFoundException(`Customer with ID ${customerId} not found`);
    }

    if (dto.preferred_branch_id) {
      const branch = await this.prisma.branch.findUnique({ where: { id: dto.preferred_branch_id } });
      if (!branch || branch.status !== Status.ACTIVE) {
        throw new BadRequestException('Selected preferred branch is invalid or inactive');
      }
    }

    const detailUpdates = resolveCustomerProfileDetails(dto, {
      marital_status: existing.marital_status,
      has_gst: existing.has_gst,
      gst_number: existing.gst_number,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.update({
        where: { id: customerId },
        data: {
          ...(dto.full_name !== undefined && { full_name: dto.full_name.trim() }),
          ...detailUpdates,
          ...(dto.preferred_branch_id !== undefined && { preferred_branch_id: dto.preferred_branch_id }),
          ...(dto.status !== undefined && { status: dto.status }),
        },
        include: {
          preferred_branch: { select: { id: true, code: true, name: true, city: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'CUSTOMER_UPDATED_BY_ADMIN',
          record_type: 'Customer',
          record_id: customerId,
          old_values: { status: existing.status, preferredBranchId: existing.preferred_branch_id },
          new_values: { status: c.status, preferredBranchId: c.preferred_branch_id },
          reason: `Customer updated by ${actor.role}`,
        },
      });

      return c;
    });

    return {
      success: true,
      message: 'Customer updated successfully',
      data: updated,
    };
  }

  /**
   * Lists customers for staff (Cashier, Manager, Admin, or Special-Day Sales Executive)
   * with linked record counts so deletion eligibility (0 invoices/schemes/payments) is explicit.
   */
  async listStaffCustomers(
    actor: { userId: string; role: string },
    query: CustomerQueryDto,
  ) {
    await this.perms.assertSalesExecutivePermission(
      actor,
      SpecialPermissionType.SPECIAL_DAY_BILLING,
      'Viewing/managing customer list',
    );

    // Search and filters of the CMS table: only the customer's own details (the staff list has no totals)
    const tableQuery = buildTableQuery({
      spec: CUSTOMER_TABLE,
      filters: parseTableFilters(query.filters, CUSTOMER_TABLE),
      search: query.search,
      searchBy: CUSTOMER_SEARCH,
    });
    const where = await applyTop(this.prisma.customer, CUSTOMER_TABLE, tableQuery);

    const { limit, offset } = listPart(query, { limit: 100, max: 100000 });

    const total = await this.prisma.customer.count({ where });
    const customers = await this.prisma.customer.findMany({
      where,
      take: limit,
      skip: offset,
      orderBy: orderByOf(CUSTOMER_TABLE, parseSort(query.sort, CUSTOMER_TABLE), [{ created_at: 'desc' }, { id: 'asc' }]),
      include: {
        preferred_branch: { select: { id: true, code: true, name: true, city: true } },
        _count: {
          select: {
            invoices: true,
            schemes: true,
            invoicePayments: true,
            payments: true,
          },
        },
        deletionRequests: {
          where: { status: DeletionRequestStatus.PENDING },
          select: { id: true, status: true, reason: true, created_at: true },
        },
      },
    });

    return {
      success: true,
      total,
      data: customers.map((c) => {
        const linkedRecordsCount =
          c._count.invoices + c._count.schemes + c._count.invoicePayments + c._count.payments;
        return {
          id: c.id,
          phone: c.phone,
          fullName: c.full_name || 'SARA Royal Patron',
          email: c.email,
          city: c.city,
          address: c.address,
          pincode: c.pincode,
          ...this.formatCustomerSummaryFields(c),
          preferredBranch: c.preferred_branch,
          status: c.status,
          createdAt: c.created_at,
          canDelete: linkedRecordsCount === 0,
          linkedCounts: {
            invoices: c._count.invoices,
            schemes: c._count.schemes,
            payments: c._count.invoicePayments + c._count.payments,
          },
          pendingDeletionRequest: c.deletionRequests[0] || null,
        };
      }),
    };
  }

  /**
   * Updates existing customer details (for authorized staff or Sales Executive when Special-Day Billing is ON).
   */
  async updateCustomerByStaff(
    actor: { userId: string; role: string },
    customerId: string,
    dto: UpdateCustomerDetailsDto,
  ) {
    await this.perms.assertSalesExecutivePermission(
      actor,
      SpecialPermissionType.SPECIAL_DAY_BILLING,
      'Editing customer details',
    );

    const existing = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!existing) {
      throw new NotFoundException(`Customer with ID ${customerId} not found`);
    }

    if (dto.preferred_branch_id) {
      const branch = await this.prisma.branch.findUnique({ where: { id: dto.preferred_branch_id } });
      if (!branch || branch.status !== Status.ACTIVE) {
        throw new BadRequestException('Selected preferred branch is invalid or inactive');
      }
    }

    const detailUpdates = resolveCustomerProfileDetails(dto, {
      marital_status: existing.marital_status,
      has_gst: existing.has_gst,
      gst_number: existing.gst_number,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.update({
        where: { id: customerId },
        data: {
          ...(dto.full_name !== undefined && { full_name: dto.full_name.trim() }),
          ...detailUpdates,
          ...(dto.preferred_branch_id !== undefined && { preferred_branch_id: dto.preferred_branch_id }),
        },
        include: {
          preferred_branch: { select: { id: true, code: true, name: true, city: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'CUSTOMER_UPDATED_BY_STAFF',
          record_type: 'Customer',
          record_id: customerId,
          old_values: {
            fullName: existing.full_name,
            email: existing.email,
            city: existing.city,
            address: existing.address,
            pincode: existing.pincode,
            panNumber: existing.pan_number,
            gstNumber: existing.gst_number,
          },
          new_values: {
            fullName: c.full_name,
            email: c.email,
            city: c.city,
            address: c.address,
            pincode: c.pincode,
            panNumber: c.pan_number,
            gstNumber: c.gst_number,
          },
          reason: `Customer details updated by ${actor.role}`,
        },
      });

      return c;
    });

    return {
      success: true,
      message: `Customer ${updated.full_name || updated.phone} updated successfully`,
      data: {
        id: updated.id,
        phone: updated.phone,
        fullName: updated.full_name,
        email: updated.email,
        city: updated.city,
        address: updated.address,
        pincode: updated.pincode,
        ...this.formatCustomerSummaryFields(updated),
        preferredBranch: updated.preferred_branch,
      },
    };
  }

  /**
   * Sales Executive (with Special-Day Billing ON) submits a deletion request for Cashier review.
   */
  async requestCustomerDeletion(
    actor: { userId: string; role: string },
    customerId: string,
    dto: RequestCustomerDeletionDto,
  ) {
    await this.perms.assertSalesExecutivePermission(
      actor,
      SpecialPermissionType.SPECIAL_DAY_BILLING,
      'Submitting customer deletion requests',
    );

    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      throw new NotFoundException(`Customer '${customerId}' not found`);
    }

    const existingPending = await this.prisma.customerDeletionRequest.findFirst({
      where: { customer_id: customerId, status: DeletionRequestStatus.PENDING },
    });
    if (existingPending) {
      throw new ConflictException('A deletion request is already pending for this customer');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.customerDeletionRequest.create({
        data: {
          customer_id: customer.id,
          customer_phone: customer.phone,
          customer_name: customer.full_name,
          requested_by_id: actor.userId,
          reason: dto.reason.trim(),
          status: DeletionRequestStatus.PENDING,
        },
        include: {
          requested_by: { select: { id: true, name: true, employee_code: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'CUSTOMER_DELETION_REQUESTED',
          record_type: 'CustomerDeletionRequest',
          record_id: req.id,
          new_values: {
            customerId: customer.id,
            customerPhone: customer.phone,
            customerName: customer.full_name,
            reason: req.reason,
          },
          reason: req.reason,
        },
      });

      return req;
    });

    return {
      success: true,
      message: 'Customer deletion request submitted to Cashier for review',
      data: created,
    };
  }

  async listDeletionRequests(
    actor: { userId: string; role: string },
    status?: DeletionRequestStatus,
  ) {
    const where: any = {};
    if (actor.role === Role.SALES_EXECUTIVE) {
      await this.perms.assertSalesExecutivePermission(
        actor,
        SpecialPermissionType.SPECIAL_DAY_BILLING,
        'Viewing customer deletion requests',
      );
      where.requested_by_id = actor.userId;
    }
    if (status) {
      where.status = status;
    }

    const requests = await this.prisma.customerDeletionRequest.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        customer: {
          select: {
            id: true,
            _count: {
              select: {
                invoices: true,
                schemes: true,
                invoicePayments: true,
                payments: true,
              },
            },
          },
        },
        requested_by: { select: { id: true, name: true, employee_code: true } },
        reviewed_by: { select: { id: true, name: true, employee_code: true } },
      },
    });

    return {
      success: true,
      data: requests,
    };
  }

  private async assertZeroLinkedFinancialRecords(tx: any, customerId: string) {
    const [invoicesCount, schemesCount, invoicePaymentsCount, schemePaymentsCount] =
      await Promise.all([
        tx.jewelleryInvoice.count({ where: { customer_id: customerId } }),
        tx.scheme.count({ where: { customer_id: customerId } }),
        tx.invoicePayment.count({ where: { customer_id: customerId } }),
        tx.schemePayment.count({ where: { customer_id: customerId } }),
      ]);

    const totalPayments = invoicePaymentsCount + schemePaymentsCount;
    if (invoicesCount > 0 || schemesCount > 0 || totalPayments > 0) {
      throw new ConflictException(
        `Customer cannot be permanently deleted because linked records exist (${invoicesCount} invoice(s), ${schemesCount} scheme(s), ${totalPayments} payment(s)).`,
      );
    }
  }

  async reviewDeletionRequest(
    actor: { userId: string; role: string },
    requestId: string,
    dto: ReviewDeletionRequestDto,
  ) {
    if (actor.role === Role.SALES_EXECUTIVE || actor.role === Role.CUSTOMER) {
      throw new ForbiddenException('Only Cashier, Manager, Supervisor, or Admin can review customer deletions');
    }

    const req = await this.prisma.customerDeletionRequest.findUnique({ where: { id: requestId } });
    if (!req) {
      throw new NotFoundException(`Deletion request '${requestId}' not found`);
    }
    if (req.status !== DeletionRequestStatus.PENDING) {
      throw new ConflictException(`Deletion request is already ${req.status}`);
    }

    const now = new Date();
    const note = dto.note?.trim() || null;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.action === 'REJECT') {
        const rejected = await tx.customerDeletionRequest.update({
          where: { id: requestId },
          data: {
            status: DeletionRequestStatus.REJECTED,
            reviewed_by_id: actor.userId,
            reviewed_at: now,
            review_note: note,
          },
        });

        await tx.auditLog.create({
          data: {
            user_id: actor.userId,
            action: 'CUSTOMER_DELETION_REJECTED',
            record_type: 'CustomerDeletionRequest',
            record_id: requestId,
            new_values: { customerPhone: req.customer_phone, note },
            reason: note || 'Deletion request rejected',
          },
        });

        return rejected;
      }

      if (req.customer_id) {
        await this.assertZeroLinkedFinancialRecords(tx, req.customer_id);
        await tx.sellingCounterOutwardVoucher.updateMany({
          where: { customer_id: req.customer_id },
          data: { customer_id: null },
        });
      }

      const approved = await tx.customerDeletionRequest.update({
        where: { id: requestId },
        data: {
          status: DeletionRequestStatus.APPROVED,
          reviewed_by_id: actor.userId,
          reviewed_at: now,
          review_note: note,
          customer_id: null,
        },
      });

      if (req.customer_id) {
        await tx.customer.delete({ where: { id: req.customer_id } });
      }

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'CUSTOMER_DELETED_ON_REQUEST',
          record_type: 'CustomerDeletionRequest',
          record_id: requestId,
          old_values: {
            deletedCustomerId: req.customer_id,
            phone: req.customer_phone,
            fullName: req.customer_name,
            requestedById: req.requested_by_id,
          },
          new_values: { status: DeletionRequestStatus.APPROVED, note },
          reason: note || req.reason,
        },
      });

      return approved;
    });

    return {
      success: true,
      message:
        dto.action === 'APPROVE'
          ? `Customer (${req.customer_phone}) permanently deleted.`
          : 'Customer deletion request rejected.',
      data: updated,
    };
  }

  async deleteCustomerByAuthorizedStaff(
    actor: { userId: string; role: string },
    customerId: string,
    reason?: string,
  ) {
    if (actor.role === Role.SALES_EXECUTIVE || actor.role === Role.CUSTOMER) {
      throw new ForbiddenException(
        'Sales Executives cannot delete customers. Submit a deletion request for Cashier review.',
      );
    }

    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) {
      throw new NotFoundException(`Customer '${customerId}' not found`);
    }

    const cleanReason = reason?.trim() || 'Duplicate or incorrect customer record removed';
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await this.assertZeroLinkedFinancialRecords(tx, customerId);

      await tx.sellingCounterOutwardVoucher.updateMany({
        where: { customer_id: customerId },
        data: { customer_id: null },
      });

      await tx.customerDeletionRequest.updateMany({
        where: { customer_id: customerId, status: DeletionRequestStatus.PENDING },
        data: {
          status: DeletionRequestStatus.APPROVED,
          reviewed_by_id: actor.userId,
          reviewed_at: now,
          review_note: cleanReason,
          customer_id: null,
        },
      });

      await tx.customer.delete({ where: { id: customerId } });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'CUSTOMER_DELETED',
          record_type: 'Customer',
          record_id: customerId,
          old_values: { phone: customer.phone, fullName: customer.full_name },
          reason: cleanReason,
        },
      });
    });

    return {
      success: true,
      message: `Customer ${customer.full_name || customer.phone} permanently deleted.`,
    };
  }
}
