import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CounterOutwardItemStatus,
  CounterOutwardStatus,
  DocumentSeriesType,
  InvoiceStatus,
  PaymentMode,
  PaymentStatus,
  PieceStatus,
  Prisma,
  RegistrationSource,
  RestockDecision,
  Role,
  SchemeStatus,
  SpecialPermissionType,
  Status,
  WhatsAppDeliveryStatus,
} from '@prisma/client';
import { PermissionsService } from '../permissions/permissions.service';
import { deriveCounterOutwardStatus } from '../selling-counters/outward-status.util';
import {
  getAuthorizedBranchIds,
  isGlobalAdmin,
  isSupervisorRole,
  resolveAuthorizedBranchId,
} from '../common/utils/branch-access.util';
import { nextDocumentNumber } from '../common/utils/document-series.util';
import {
  getPhoneLookupVariants,
  INVALID_MOBILE_MESSAGE,
  isValidIndianMobile,
  normalizePhone,
} from '../common/utils/phone.util';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { savedDiscountInput } from '../pricing-engine/fixed-price.util';
import type { SavedBillItem } from '../pricing-engine/price-hold.util';
import type { EffectiveBillingConfig, LinePricingInput } from '../pricing-engine/pricing-engine.types';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';
import { WhatsAppService } from '../whatsapp/whatsapp.service';
import { buildJewelleryInvoicePdf } from './invoice-pdf.util';
import {
  CancelPendingInvoiceDto,
  CreateInvoiceDto,
  FinalizePendingInvoiceDto,
  InspectRestockReversalDto,
  InvoiceItemDto,
  InvoiceQueryDto,
  RecordInvoicePaymentDto,
  ReverseInvoiceDto,
  SendInvoiceWhatsAppDto,
  UpdatePendingInvoiceDto,
} from './dto/create-invoice.dto';
import { listPart } from '../common/utils/list-part.util';
import { applyTop, buildTableQuery, orderByOf, parseSort, parseTableFilters } from '../common/utils/table-query.util';
import { INVOICE_SEARCH, INVOICE_TABLE } from './invoice-table';

/** The part of a saved bill's discount that staff typed; discounts from pricing rules are not counted. */
function typedDiscountOf(items: Array<{ discount_amount?: number | null; pricing_snapshot?: unknown }>): number {
  return items.reduce((sum, i) => {
    const typed = (i.pricing_snapshot as { typed_discount?: number } | null | undefined)?.typed_discount;
    return sum + (typed ?? i.discount_amount ?? 0);
  }, 0);
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly stockLedger?: StockLedgerService,
    @Optional() private readonly whatsappService?: WhatsAppService,
    @Optional() private readonly permissionsService?: PermissionsService,
    @Optional() private readonly pricingEngine?: PricingEngineService,
  ) {}

  private get perms() {
    return this.permissionsService ?? new PermissionsService(this.prisma);
  }

  private get pricing() {
    return this.pricingEngine ?? new PricingEngineService(this.prisma);
  }

  private async generateInvoiceNumber(branchCode: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `INV-${branchCode.toUpperCase()}-${year}-`;
    const count = await this.prisma.jewelleryInvoice.count({
      where: { invoice_number: { startsWith: prefix } },
    });
    return `${prefix}${String(count + 1).padStart(5, '0')}`;
  }

  private async generateInvoiceReceiptNumber(branchCode: string, offset = 0): Promise<string> {
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `RCT-INV-${branchCode.toUpperCase()}-${yy}${mm}-`;
    const count = await this.prisma.invoicePayment.count({
      where: { receipt_number: { startsWith: prefix } },
    });
    return `${prefix}${String(count + 1 + offset).padStart(5, '0')}`;
  }

  private async getBranchBillingConfig(branchId: string): Promise<EffectiveBillingConfig> {
    return this.pricing.getBranchBillingConfig(branchId);
  }

  private invoiceIncludeClause() {
    return {
      branch: { select: { id: true, code: true, name: true, city: true } },
      selling_counter: { select: { id: true, code: true, name: true } },
      customer: true,
      sales_executive: { select: { id: true, name: true, employee_code: true } },
      prepared_by: { select: { id: true, name: true, employee_code: true } },
      cashier: { select: { id: true, name: true, employee_code: true } },
      discount_applied_by: { select: { id: true, name: true, role: true, employee_code: true } },
      cancelled_by: { select: { id: true, name: true, employee_code: true } },
      scheme: { select: { id: true, scheme_number: true } },
      items: true,
      payments: {
        include: {
          recorded_by_employee: { select: { id: true, name: true, employee_code: true } },
        },
      },
      reversals: {
        orderBy: { created_at: 'desc' as const },
        include: {
          approved_by: { select: { id: true, name: true, employee_code: true } },
          inspected_by: { select: { id: true, name: true, employee_code: true } },
        },
      },
      whatsappDeliveries: {
        orderBy: { created_at: 'desc' as const },
      },
    };
  }

  private formatInvoice(inv: any) {
    const preDiscountTotal =
      (inv.subtotal || 0) + (inv.making_charges_total || 0) + (inv.stone_charges_total || 0);
    const discountPercent =
      preDiscountTotal > 0
        ? Number((((inv.discount_amount || 0) / preDiscountTotal) * 100).toFixed(2))
        : 0;
    return {
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      purchasedAt: inv.purchased_at,
      status: inv.status,
      isFinalized: inv.is_finalized ?? true,
      finalizedAt: inv.is_finalized === false ? null : inv.finalized_at || inv.purchased_at,
      preparedAt: inv.prepared_at || null,
      discountAppliedAt: inv.discount_applied_at || null,
      cancelledAt: inv.cancelled_at || null,
      cancelReason: inv.cancel_reason || null,
      printCount: inv.print_count ?? 0,
      lastPrintedAt: inv.last_printed_at || null,
      sellingCounterId: inv.selling_counter_id || null,
      sellingCounter: inv.selling_counter || null,
      sellingCounterOutwardId: inv.selling_counter_outward_id || null,
      subtotal: inv.subtotal,
      makingChargesTotal: inv.making_charges_total,
      stoneChargesTotal: inv.stone_charges_total,
      discountAmount: inv.discount_amount,
      discountPercent,
      gstAmount: inv.gst_amount,
      roundingAmount: inv.rounding_amount ?? 0,
      schemeRedeemedAmount: inv.scheme_redeemed_amount,
      totalAmount: inv.total_amount,
      amountPaid: inv.amount_paid,
      balanceDue: inv.balance_due,
      totalGoldWeightGm: Number((inv.total_gold_weight_gm || 0).toFixed(3)),
      remarks: inv.remarks,
      branch: inv.branch,
      customer: inv.customer
        ? {
            id: inv.customer.id,
            fullName: inv.customer.full_name || 'SARA Royal Patron',
            phone: inv.customer.phone,
            email: inv.customer.email,
            address: inv.customer.address ?? null,
            panNumber: inv.customer.pan_number ?? null,
            gstNumber: inv.customer.gst_number ?? null,
          }
        : undefined,
      salesExecutive: inv.sales_executive
        ? {
            id: inv.sales_executive.id,
            name: inv.sales_executive.name,
            employeeCode: inv.sales_executive.employee_code,
          }
        : null,
      preparedBy: inv.prepared_by
        ? {
            id: inv.prepared_by.id,
            name: inv.prepared_by.name,
            employeeCode: inv.prepared_by.employee_code,
          }
        : null,
      cashier: inv.cashier
        ? {
            id: inv.cashier.id,
            name: inv.cashier.name,
            employeeCode: inv.cashier.employee_code,
          }
        : null,
      discountAppliedBy: inv.discount_applied_by
        ? {
            id: inv.discount_applied_by.id,
            name: inv.discount_applied_by.name,
            role: inv.discount_applied_by.role,
            employeeCode: inv.discount_applied_by.employee_code,
          }
        : null,
      cancelledBy: inv.cancelled_by
        ? {
            id: inv.cancelled_by.id,
            name: inv.cancelled_by.name,
            employeeCode: inv.cancelled_by.employee_code,
          }
        : null,
      redeemedScheme: inv.scheme
        ? {
            id: inv.scheme.id,
            schemeNumber: inv.scheme.scheme_number,
          }
        : null,
      items: (inv.items || []).map((item: any) => ({
        id: item.id,
        productId: item.product_id,
        pieceId: item.piece_id || null,
        barcode: item.barcode || null,
        purchaseInwardLineId: item.purchase_inward_line_id || null,
        sellingCounterOutwardId: item.selling_counter_outward_id || null,
        sku: item.sku,
        itemName: item.item_name,
        categoryName: item.category_name,
        material: item.material,
        purity: item.purity,
        quantity: item.quantity,
        grossWeightGm: item.gross_weight_gm,
        netWeightGm: item.net_weight_gm,
        stoneWeightGm: item.stone_weight_gm ?? 0,
        diamondWeightCt: item.diamond_weight_ct,
        ratePerGm: item.rate_per_gm,
        metalValue: item.metal_value,
        makingCharge: item.making_charge,
        stoneCharge: item.stone_charge,
        discountAmount: item.discount_amount,
        /** What the bill screen shows in the Discount box; for a Fixed item it includes GST */
        discountInput: savedDiscountInput(item),
        fixedPrice: item.pricing_snapshot?.fixed_price ?? null,
        gstRate: item.gst_rate,
        gstAmount: item.gst_amount,
        lineTotal: item.line_total,
      })),
      payments: (inv.payments || []).map((p: any) => ({
        id: p.id,
        receiptNumber: p.receipt_number,
        amount: p.amount,
        paymentMode: p.payment_mode,
        transactionReference: p.transaction_reference,
        paymentStatus: p.payment_status,
        paidAt: p.paid_at,
        recordedBy: p.recorded_by_employee?.name || 'Counter',
      })),
      reversals: (inv.reversals || []).map((r: any) => ({
        id: r.id,
        reversalNumber: r.reversal_number,
        reversalType: r.reversal_type,
        reason: r.reason,
        refundAmount: r.refund_amount,
        restockDecision: r.restock_decision,
        approvedBy: r.approved_by?.name || null,
        inspectedBy: r.inspected_by?.name || null,
        inspectedAt: r.inspected_at,
        inspectionNote: r.inspection_note,
        createdAt: r.created_at,
      })),
      whatsappDeliveries: (inv.whatsappDeliveries || []).map((w: any) => ({
        id: w.id,
        recipientPhone: w.recipient_phone,
        provider: w.provider,
        status: w.status,
        attemptNumber: w.attempt_number,
        providerMessageId: w.provider_message_id,
        failureReason: w.failure_reason,
        sentAt: w.sent_at,
        deliveredAt: w.delivered_at,
        failedAt: w.failed_at,
        createdAt: w.created_at,
      })),
    };
  }

  /**
   * Lists open Selling Counter Outward handovers waiting in the Cashier's Branch Unit billing queue.
   */
  async getBillingQueue(actor: { userId: string; role: string }, branchId?: string) {
    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.SellingCounterOutwardVoucherWhereInput = {
      status: {
        in: [
          CounterOutwardStatus.HANDED_OVER,
          CounterOutwardStatus.PARTIALLY_BILLED,
          CounterOutwardStatus.RETURN_REQUESTED,
        ],
      },
      items: {
        some: {
          item_status: {
            in: [
              CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
              CounterOutwardItemStatus.WITH_CASHIER,
            ],
          },
        },
      },
    };

    if (authorized !== null) {
      if (branchId && !authorized.includes(branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch billing queue');
      }
      where.branch_id = branchId ? branchId : { in: authorized };
    } else if (branchId) {
      where.branch_id = branchId;
    }

    const queue = await this.prisma.sellingCounterOutwardVoucher.findMany({
      where,
      orderBy: { handed_over_at: 'desc' },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true } },
        sales_executive: { select: { id: true, name: true, employee_code: true } },
        customer: { select: { id: true, full_name: true, phone: true } },
        items: {
          include: {
            piece: {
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
                current_status: true,
                is_blocked_for_billing: true,
                pending_invoice_id: true,
                product_id: true,
                purchase_inward_line_id: true,
                making_charge_pct: true,
                making_charge_fixed: true,
                stone_charge: true,
                product: {
                  select: {
                    id: true,
                    sku: true,
                    name: true,
                    category: { select: { name: true } },
                    components: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    return { success: true, data: queue };
  }

  private assertDiscountPolicy(
    actor: { userId: string; role: string },
    maxCashierPct: number,
    preDiscountTotal: number,
    discountTotal: number,
    explicitDiscountPct?: number,
    existingInvoice?: {
      discount_amount: number;
      discount_applied_by_id: string | null;
    } | null,
  ) {
    if (actor.role === Role.SALES_EXECUTIVE) {
      if (discountTotal > 0 || (explicitDiscountPct ?? 0) > 0) {
        throw new ForbiddenException('Sales Executives cannot apply or modify discounts');
      }
      return;
    }

    const effectivePct =
      preDiscountTotal > 0 ? Number(((discountTotal / preDiscountTotal) * 100).toFixed(2)) : 0;

    if (actor.role === Role.CASHIER) {
      const unchangedApprovedDiscount =
        Boolean(existingInvoice?.discount_applied_by_id) &&
        explicitDiscountPct === undefined &&
        Math.abs(discountTotal - (existingInvoice?.discount_amount ?? 0)) < 0.01;
      if (unchangedApprovedDiscount) {
        return;
      }

      if (
        (discountTotal > 0 && effectivePct > maxCashierPct + 0.001) ||
        (explicitDiscountPct !== undefined && explicitDiscountPct > maxCashierPct + 0.001)
      ) {
        throw new ForbiddenException(
          `Discount (${Math.max(effectivePct, explicitDiscountPct ?? 0)}%) exceeds Cashier limit (${maxCashierPct}%). Only a Manager, Supervisor, or Admin can apply a higher discount.`,
        );
      }
    }
  }

  private async resolveCustomerForInvoice(
    actor: { userId: string; role: string },
    branchId: string,
    customerIdInput?: string,
    phoneInput?: string,
    nameInput?: string,
  ): Promise<string> {
    if (customerIdInput?.trim()) {
      const cust = await this.prisma.customer.findUnique({ where: { id: customerIdInput.trim() } });
      if (!cust) {
        throw new NotFoundException(`Customer ${customerIdInput} not found`);
      }
      return cust.id;
    }

    const effectivePhone = phoneInput?.trim();
    if (!effectivePhone) {
      throw new BadRequestException('Customer ID or Customer mobile number is required');
    }
    if (!isValidIndianMobile(effectivePhone)) {
      throw new BadRequestException(INVALID_MOBILE_MESSAGE);
    }

    const variants = getPhoneLookupVariants(effectivePhone);
    const normalized = normalizePhone(effectivePhone);
    let existingCustomer = await this.prisma.customer.findFirst({
      where: { OR: variants.map((phone) => ({ phone })) },
    });

    if (!existingCustomer) {
      existingCustomer = await this.prisma.customer.create({
        data: {
          phone: normalized,
          full_name: nameInput?.trim() || 'Walk-in Patron',
          preferred_branch_id: branchId,
          registration_source: isGlobalAdmin(actor.role)
            ? RegistrationSource.ADMIN_PANEL
            : RegistrationSource.STAFF_ASSISTED,
          created_by_employee_id: actor.userId,
          membership_tier: 'SARA Privilege Member',
          status: Status.ACTIVE,
        },
      });
    }

    return existingCustomer.id;
  }

  private async loadValidatedCounterOutward(outwardId: string, branchId: string) {
    const counterOutward = await this.prisma.sellingCounterOutwardVoucher.findUnique({
      where: { id: outwardId },
      include: {
        items: {
          include: {
            piece: {
              include: {
                product: {
                  include: {
                    components: true,
                    category: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!counterOutward) {
      throw new NotFoundException(`Selling Counter Outward '${outwardId}' not found`);
    }
    if (counterOutward.branch_id !== branchId) {
      throw new ForbiddenException('Selling Counter Outward belongs to a different branch unit');
    }
    const allowedOutwardStatuses: CounterOutwardStatus[] = [
      CounterOutwardStatus.HANDED_OVER,
      CounterOutwardStatus.PARTIALLY_BILLED,
      CounterOutwardStatus.RETURN_REQUESTED,
    ];
    if (!allowedOutwardStatuses.includes(counterOutward.status)) {
      throw new ConflictException(
        `Selling Counter Outward ${counterOutward.voucher_number} is already ${counterOutward.status}`,
      );
    }
    return counterOutward;
  }

  private async computeInvoiceLineItems(
    items: InvoiceItemDto[],
    branchId: string,
    billingConfig: EffectiveBillingConfig,
    counterOutward: {
      id: string;
      voucher_number: string;
      branch_id: string;
      counter_id: string;
      sales_executive_id: string | null;
      billed_invoice_id: string | null;
      status: CounterOutwardStatus;
      items: Array<{
        id: string;
        piece_id: string;
        item_status: CounterOutwardItemStatus;
        cashier_receipt_confirmed: boolean;
        piece?: {
          id: string;
          piece_code?: string;
          barcode?: string | null;
          item_name?: string;
          material?: string;
          purity?: string;
          gross_weight_gm?: number;
          net_gold_weight_gm?: number;
          actual_net_weight_gm?: number | null;
          actual_gross_weight_gm?: number | null;
          actual_stone_weight_gm?: number | null;
          stone_weight_gm?: number;
          diamond_weight_ct?: number;
          product_id?: string | null;
          purchase_inward_line_id?: string | null;
          current_status?: PieceStatus;
          current_branch_id?: string;
          is_blocked_for_billing?: boolean;
          block_reason?: string | null;
          pending_invoice_id?: string | null;
        } | null;
      }>;
    } | null,
    options: {
      requireCashierConfirmedCustody: boolean;
      currentPendingInvoiceId: string | null;
      overallDiscountPercent?: number;
      actorRole?: string;
      /** Items already saved on the pending bill: they keep their price for 24 hours */
      savedItems?: SavedBillItem[];
    },
  ) {
    const outwardPiecesById = new Map<string, any>();
    const outwardPiecesByBarcode = new Map<string, any>();
    const outwardItemsByPieceId = new Map<string, any>();
    if (counterOutward) {
      for (const oi of counterOutward.items) {
        outwardPiecesById.set(oi.piece_id, oi.piece);
        outwardItemsByPieceId.set(oi.piece_id, oi);
        if (oi.piece?.barcode) {
          outwardPiecesByBarcode.set(oi.piece.barcode.toUpperCase(), oi.piece);
        }
      }
    }

    const billedPieceIds: string[] = [];
    const lineInputs: LinePricingInput[] = [];
    const lineMeta: Array<{
      product_id: string | null;
      piece_id: string | null;
      barcode: string | null;
      purchase_inward_line_id: string | null;
      selling_counter_outward_id: string | null;
      sku: string | null;
      item_name: string;
      category_name: string | null;
      stone_weight_gm: number;
    }> = [];

    for (const item of items) {
      let linkedPiece: any = null;
      if (item.piece_id) {
        linkedPiece =
          outwardPiecesById.get(item.piece_id) ||
          (await this.prisma.jewelleryPiece?.findUnique({
            where: { id: item.piece_id },
            include: {
              product: {
                include: {
                  components: true,
                  category: { select: { name: true } },
                },
              },
            },
          }));
      } else if (item.barcode) {
        linkedPiece =
          outwardPiecesByBarcode.get(item.barcode.trim().toUpperCase()) ||
          (await this.prisma.jewelleryPiece?.findUnique({
            where: { barcode: item.barcode.trim().toUpperCase() },
            include: {
              product: {
                include: {
                  components: true,
                  category: { select: { name: true } },
                },
              },
            },
          }));
      }

      if (counterOutward && !linkedPiece) {
        throw new BadRequestException(
          `Item '${item.item_name}' must map to a piece in Selling Counter Outward ${counterOutward.voucher_number}`,
        );
      }

      if (linkedPiece) {
        if (counterOutward) {
          const outwardItem = outwardItemsByPieceId.get(linkedPiece.id);
          if (!outwardItem) {
            throw new BadRequestException(
              `Piece ${linkedPiece.barcode || linkedPiece.piece_code} does not belong to Selling Counter Outward ${counterOutward.voucher_number}`,
            );
          }
          if (options.requireCashierConfirmedCustody) {
            if (
              outwardItem.item_status === CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT ||
              !outwardItem.cashier_receipt_confirmed
            ) {
              throw new BadRequestException(
                `Cashier must confirm physical receipt of piece ${linkedPiece.barcode || linkedPiece.piece_code} before creating invoice`,
              );
            }
            if (outwardItem.item_status !== CounterOutwardItemStatus.WITH_CASHIER) {
              throw new ConflictException(
                `Piece ${linkedPiece.barcode || linkedPiece.piece_code} is ${outwardItem.item_status} and cannot be billed`,
              );
            }
          } else if (
            outwardItem.item_status !== CounterOutwardItemStatus.WITH_CASHIER &&
            outwardItem.item_status !== CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT
          ) {
            throw new ConflictException(
              `Piece ${linkedPiece.barcode || linkedPiece.piece_code} is ${outwardItem.item_status} and cannot be prepared`,
            );
          }
        }
        if (linkedPiece.current_branch_id !== branchId) {
          throw new ForbiddenException(
            `Piece ${linkedPiece.barcode || linkedPiece.piece_code} belongs to another branch`,
          );
        }
        if (linkedPiece.is_blocked_for_billing) {
          throw new BadRequestException(
            `Piece ${linkedPiece.barcode || linkedPiece.piece_code} is blocked for billing: ${linkedPiece.block_reason || 'Hold'}`,
          );
        }
        if (linkedPiece.current_status !== PieceStatus.PENDING_BILLING) {
          throw new ConflictException(
            `Piece ${linkedPiece.barcode || linkedPiece.piece_code} is not in PENDING_BILLING (current: ${linkedPiece.current_status})`,
          );
        }
        if (
          linkedPiece.pending_invoice_id &&
          linkedPiece.pending_invoice_id !== options.currentPendingInvoiceId
        ) {
          throw new ConflictException(
            `Piece ${linkedPiece.barcode || linkedPiece.piece_code} is already reserved on another PENDING invoice`,
          );
        }
        if (billedPieceIds.includes(linkedPiece.id)) {
          throw new BadRequestException(
            `Duplicate piece ${linkedPiece.barcode || linkedPiece.piece_code} in invoice`,
          );
        }
        billedPieceIds.push(linkedPiece.id);
      }

      const product =
        linkedPiece?.product ??
        (item.product_id
          ? await this.prisma.product?.findUnique({ where: { id: item.product_id }, include: { components: true } })
          : null);
      const line = await this.pricing.billLine(item, linkedPiece, product, {
        saved: options.savedItems,
        actorRole: options.actorRole,
      });
      lineInputs.push(line);
      const stoneWt = linkedPiece?.actual_stone_weight_gm ?? linkedPiece?.stone_weight_gm ?? 0;

      lineMeta.push({
        product_id: item.product_id || linkedPiece?.product_id || null,
        piece_id: linkedPiece?.id || null,
        barcode: linkedPiece?.barcode || item.barcode || null,
        purchase_inward_line_id: linkedPiece?.purchase_inward_line_id || null,
        selling_counter_outward_id: counterOutward?.id || null,
        sku: item.sku || linkedPiece?.product?.sku || null,
        item_name: item.item_name.trim() || linkedPiece?.item_name,
        category_name: item.category_name || linkedPiece?.product?.category?.name || null,
        stone_weight_gm: stoneWt,
      });
    }

    if (counterOutward && billedPieceIds.length === 0) {
      throw new BadRequestException(
        `Select at least one valid piece from Selling Counter Outward ${counterOutward.voucher_number}`,
      );
    }

    const priced = await this.pricing.computeLineItemsPricing(lineInputs, {
      branchId,
      billingConfig,
      overallDiscountPercent: options.overallDiscountPercent,
      actorRole: options.actorRole,
      enforceManualOverridePolicy: true,
      requireReason: true,
    });

    const computedItems = priced.items.map((line, idx) => ({
      product_id: lineMeta[idx].product_id,
      piece_id: lineMeta[idx].piece_id,
      barcode: lineMeta[idx].barcode,
      purchase_inward_line_id: lineMeta[idx].purchase_inward_line_id,
      selling_counter_outward_id: lineMeta[idx].selling_counter_outward_id,
      sku: lineMeta[idx].sku,
      item_name: lineMeta[idx].item_name,
      category_name: lineMeta[idx].category_name,
      material: line.material,
      purity: line.purity,
      quantity: line.quantity,
      gross_weight_gm: line.gross_weight_gm,
      net_weight_gm: line.net_weight_gm,
      stone_weight_gm: lineMeta[idx].stone_weight_gm,
      diamond_weight_ct: line.diamond_weight_ct,
      rate_per_gm: line.rate_per_gm,
      metal_value: line.metal_value,
      making_charge: line.making_charge,
      stone_charge: line.stone_charge,
      discount_amount: line.discount_amount,
      gst_rate: line.gst_rate,
      gst_amount: line.gst_amount,
      line_total: line.line_total,
      pricing_snapshot: line.snapshot as Prisma.InputJsonObject,
    }));

    return {
      computedItems,
      billedPieceIds,
      subtotal: priced.subtotal,
      makingChargesTotal: priced.makingChargesTotal,
      stoneChargesTotal: priced.stoneChargesTotal,
      discountTotal: priced.discountTotal,
      typedDiscountTotal: priced.typedDiscountTotal,
      typedChanges: priced.items.flatMap((line, idx) =>
        line.typed_changes.length > 0
          ? [{ item: lineMeta[idx].item_name, changes: line.typed_changes, reason: line.snapshot.reason, calculated: line.calculated_total, billed: line.line_total }]
          : [],
      ),
      preDiscountTotal: priced.preDiscountTotal,
      gstTotal: priced.gstTotal,
      totalGoldWeightGm: priced.totalGoldWeightGm,
      grossBillTotal: priced.grossBillTotal,
      roundingAmount: priced.roundingAmount,
    };
  }

  private async validateSchemeRedemption(
    customerId: string,
    grossBillTotal: number,
    schemeId?: string | null,
    requestedAmount?: number,
  ): Promise<number> {
    if (!schemeId) return 0;
    const scheme = await this.prisma.scheme.findUnique({ where: { id: schemeId } });
    if (!scheme || scheme.customer_id !== customerId) {
      throw new BadRequestException('Selected scheme does not belong to this customer');
    }
    if (scheme.status !== SchemeStatus.COMPLETED && scheme.status !== SchemeStatus.MATURED) {
      throw new BadRequestException(
        `Only COMPLETED or MATURED schemes can be redeemed (current status: ${scheme.status})`,
      );
    }
    const maxSchemeValue = scheme.total_amount_paid + (scheme.bonus_credited_amount || 0);
    return Math.min(grossBillTotal, requestedAmount ?? maxSchemeValue);
  }

  private normalizePayments(
    dto: {
      payments?: Array<{
        payment_mode: PaymentMode;
        amount: number;
        transaction_reference?: string;
        remarks?: string;
      }>;
      payment_mode?: PaymentMode;
      amount_paid?: number;
      transaction_reference?: string;
      remarks?: string;
    },
    netPayableTotal: number,
  ) {
    const paymentEntries =
      dto.payments && dto.payments.length > 0
        ? dto.payments
        : dto.payment_mode
          ? [
              {
                payment_mode: dto.payment_mode,
                amount: dto.amount_paid ?? netPayableTotal,
                transaction_reference: dto.transaction_reference,
                remarks: dto.remarks,
              },
            ]
          : netPayableTotal > 0
            ? [
                {
                  payment_mode: PaymentMode.CASH,
                  amount: netPayableTotal,
                  transaction_reference: dto.transaction_reference,
                  remarks: dto.remarks,
                },
              ]
            : [];

    const amountPaid = paymentEntries.reduce((sum, p) => sum + p.amount, 0);
    if (amountPaid > netPayableTotal) {
      throw new BadRequestException(
        `Paid amount (₹${amountPaid}) cannot exceed payable total (₹${netPayableTotal})`,
      );
    }

    const balanceDue = Math.max(0, netPayableTotal - amountPaid);
    const invoiceStatus = balanceDue <= 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;
    return { paymentEntries, amountPaid, balanceDue, invoiceStatus };
  }

  private async commitSoldPiecesAndOutward(
    tx: any,
    actor: { userId: string; role: string },
    branchId: string,
    invoice: any,
    counterOutward: {
      id: string;
      counter_id: string;
      billed_invoice_id: string | null;
      items: Array<{ piece_id: string; item_status: CounterOutwardItemStatus }>;
    } | null,
    billedPieceIds: string[],
    computedItems: Array<{ product_id: string | null; quantity: number }>,
    schemeId?: string | null,
  ) {
    if (billedPieceIds.length > 0) {
      const invItemsByPiece = new Map<string, string>();
      for (const invItem of invoice.items || []) {
        if (invItem.piece_id) {
          invItemsByPiece.set(invItem.piece_id, invItem.id);
        }
      }

      for (const pieceId of billedPieceIds) {
        await tx.jewelleryPiece.update({
          where: { id: pieceId },
          data: {
            current_status: PieceStatus.SOLD,
            pending_invoice_id: null,
            current_counter_outward_id: null,
            current_custodian_id: null,
            sold_invoice_id: invoice.id,
            sold_invoice_item_id: invItemsByPiece.get(pieceId) || null,
          },
        });

        if (counterOutward) {
          await tx.sellingCounterOutwardItem.updateMany({
            where: {
              counter_outward_id: counterOutward.id,
              piece_id: pieceId,
            },
            data: {
              item_status: CounterOutwardItemStatus.BILLED,
              billed_invoice_id: invoice.id,
              billed_invoice_item_id: invItemsByPiece.get(pieceId) || null,
            },
          });
        }

        if (this.stockLedger) {
          await this.stockLedger.recordEntry(tx, {
            pieceId,
            fromStatus: PieceStatus.PENDING_BILLING,
            toStatus: PieceStatus.SOLD,
            fromBranchId: branchId,
            toBranchId: branchId,
            fromCounterId: counterOutward?.counter_id || null,
            voucherType: 'SALES_INVOICE',
            voucherId: invoice.id,
            voucherNumber: invoice.invoice_number,
            performedById: actor.userId,
            notes: `Sold on finalized invoice ${invoice.invoice_number}`,
          });
        }
      }
    }

    if (counterOutward) {
      const billedSet = new Set(billedPieceIds);
      const simulatedItems = (counterOutward.items || []).map((oi: any) =>
        billedSet.has(oi.piece_id) ? { ...oi, item_status: CounterOutwardItemStatus.BILLED } : oi,
      );
      const nextOutwardStatus = deriveCounterOutwardStatus(simulatedItems);
      await tx.sellingCounterOutwardVoucher.update({
        where: { id: counterOutward.id },
        data: {
          status: nextOutwardStatus,
          billed_invoice_id: counterOutward.billed_invoice_id || invoice.id,
        },
      });
    }

    for (const item of computedItems) {
      if (item.product_id) {
        const stock = await tx.productBranch.findUnique({
          where: {
            product_id_branch_id: { product_id: item.product_id, branch_id: branchId },
          },
        });
        if (stock && stock.stock_quantity > 0) {
          await tx.productBranch.update({
            where: {
              product_id_branch_id: { product_id: item.product_id, branch_id: branchId },
            },
            data: {
              stock_quantity: Math.max(0, stock.stock_quantity - item.quantity),
            },
          });
        }
      }
    }

    if (schemeId) {
      await tx.scheme.update({
        where: { id: schemeId },
        data: { status: SchemeStatus.CLOSED },
      });
    }
  }

  /**
   * Create invoice:
   * - Special-Day enabled SALES_EXECUTIVE -> saves in PENDING status with piece reservation only.
   * - CASHIER / MANAGER / SUPERVISOR / ADMIN -> validates Cashier discount limit and finalizes atomically.
   */
  async createInvoice(
    actor: { userId: string; role: string },
    dto: CreateInvoiceDto,
  ) {
    const isSalesExec = actor.role === Role.SALES_EXECUTIVE;
    if (isSalesExec) {
      await this.perms.assertSalesExecutivePermission(
        actor,
        SpecialPermissionType.SPECIAL_DAY_BILLING,
        'Preparing sales invoices',
      );
      if (dto.finalize === true) {
        throw new ForbiddenException('Sales Executives cannot finalize invoices');
      }
      if (
        (dto.payments && dto.payments.length > 0) ||
        (dto.amount_paid !== undefined && dto.amount_paid > 0) ||
        dto.payment_mode !== undefined
      ) {
        throw new ForbiddenException('Sales Executives cannot collect or record customer payments');
      }
      if (dto.scheme_id || (dto.scheme_redeemed_amount !== undefined && dto.scheme_redeemed_amount > 0)) {
        throw new ForbiddenException('Sales Executives cannot apply Gold SIP scheme redemptions');
      }
      if (
        (dto.discount_percent !== undefined && dto.discount_percent > 0) ||
        dto.items.some((i) => (i.discount_amount ?? 0) > 0 || (i.discount_percent ?? 0) > 0)
      ) {
        throw new ForbiddenException('Sales Executives cannot apply or modify discounts');
      }
      if (!dto.selling_counter_outward_id?.trim()) {
        throw new BadRequestException(
          'Select a Selling Counter Outward voucher to prepare a Special-Day PENDING invoice',
        );
      }
    }

    if (dto.request_key) {
      const existingByKey = await this.prisma.jewelleryInvoice.findUnique({
        where: { request_key: dto.request_key },
        include: this.invoiceIncludeClause(),
      });
      if (existingByKey) {
        return {
          success: true,
          idempotentReplay: true,
          message: `Invoice ${existingByKey.invoice_number} already processed.`,
          data: this.formatInvoice(existingByKey),
        };
      }
    }

    const branchId = await resolveAuthorizedBranchId(this.prisma, actor, dto.branch_id);
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    const counterOutward = dto.selling_counter_outward_id
      ? await this.loadValidatedCounterOutward(dto.selling_counter_outward_id, branch.id)
      : null;

    const customerId = await this.resolveCustomerForInvoice(
      actor,
      branch.id,
      dto.customer_id || counterOutward?.customer_id || undefined,
      dto.customer_phone || counterOutward?.customer_phone || undefined,
      dto.customer_name || counterOutward?.customer_name || undefined,
    );

    const billingConfig = await this.getBranchBillingConfig(branch.id);
    const calc = await this.computeInvoiceLineItems(dto.items, branch.id, billingConfig, counterOutward, {
      requireCashierConfirmedCustody: !isSalesExec,
      currentPendingInvoiceId: null,
      overallDiscountPercent: isSalesExec ? undefined : dto.discount_percent,
      actorRole: actor.role,
    });

    this.assertDiscountPolicy(
      actor,
      billingConfig.cashier_max_discount_pct ?? 5,
      calc.preDiscountTotal,
      calc.typedDiscountTotal,
      dto.discount_percent,
    );

    const { grossBillTotal, roundingAmount } = calc;

    const schemeRedeemedAmount = isSalesExec
      ? 0
      : await this.validateSchemeRedemption(
          customerId,
          grossBillTotal,
          dto.scheme_id,
          dto.scheme_redeemed_amount,
        );

    const netPayableTotal = Math.max(0, grossBillTotal - schemeRedeemedAmount);
    const fallbackInvoiceNumber = await this.generateInvoiceNumber(branch.code);
    const salesExecutiveId =
      dto.sales_executive_id ||
      counterOutward?.sales_executive_id ||
      (isSalesExec ? actor.userId : null);

    // Special-Day Sales Executive Path: Always PENDING & unfinalized with piece reservation
    if (isSalesExec) {
      const preparedAt = new Date();
      const pendingInvoice = await this.prisma.$transaction(async (tx) => {
        if (counterOutward && typeof (tx as any).$queryRaw === 'function') {
          await tx.$queryRaw(
            Prisma.sql`SELECT id FROM "SellingCounterOutwardVoucher" WHERE id = ${counterOutward.id} FOR UPDATE`,
          );
          const freshOutward = await tx.sellingCounterOutwardVoucher.findUnique({
            where: { id: counterOutward.id },
            include: { items: true },
          });
          for (const pid of calc.billedPieceIds) {
            const freshItem = freshOutward?.items?.find((i: any) => i.piece_id === pid);
            if (
              !freshItem ||
              (freshItem.item_status !== CounterOutwardItemStatus.WITH_CASHIER &&
                freshItem.item_status !== CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT)
            ) {
              throw new ConflictException(`Piece '${pid}' is no longer open for billing`);
            }
          }
        }

        if (calc.billedPieceIds.length > 0 && typeof (tx as any).$queryRaw === 'function') {
          await tx.$queryRaw(
            Prisma.sql`SELECT id FROM "JewelleryPiece" WHERE id IN (${Prisma.join(calc.billedPieceIds)}) FOR UPDATE`,
          );
          const lockedPieces = await tx.jewelleryPiece.findMany({
            where: { id: { in: calc.billedPieceIds } },
          });
          for (const lp of lockedPieces) {
            if (lp.current_status !== PieceStatus.PENDING_BILLING || lp.is_blocked_for_billing) {
              throw new ConflictException(
                `Piece ${lp.barcode || lp.piece_code} is no longer available for billing`,
              );
            }
            if (lp.pending_invoice_id) {
              throw new ConflictException(
                `Piece ${lp.barcode || lp.piece_code} is already reserved on another PENDING invoice`,
              );
            }
          }
        }

        const invoiceNumber = (tx as any).documentSeries
          ? await nextDocumentNumber(tx, DocumentSeriesType.SALES_INVOICE, {
              branchId: branch.id,
              branchCode: branch.code,
            })
          : fallbackInvoiceNumber;

        const created = await tx.jewelleryInvoice.create({
          data: {
            invoice_number: invoiceNumber,
            customer_id: customerId,
            branch_id: branch.id,
            selling_counter_id: counterOutward?.counter_id || null,
            selling_counter_outward_id: counterOutward?.id || null,
            sales_executive_id: salesExecutiveId,
            prepared_by_id: actor.userId,
            prepared_at: preparedAt,
            cashier_id: null,
            subtotal: calc.subtotal,
            making_charges_total: calc.makingChargesTotal,
            stone_charges_total: calc.stoneChargesTotal,
            discount_amount: calc.discountTotal,
            gst_amount: calc.gstTotal,
            rounding_amount: roundingAmount,
            scheme_id: null,
            scheme_redeemed_amount: 0,
            total_amount: netPayableTotal,
            amount_paid: 0,
            balance_due: netPayableTotal,
            total_gold_weight_gm: Number(calc.totalGoldWeightGm.toFixed(3)),
            status: InvoiceStatus.PENDING,
            is_finalized: false,
            finalized_at: null,
            request_key: dto.request_key || null,
            remarks: dto.remarks,
            items: { create: calc.computedItems },
          },
          include: this.invoiceIncludeClause(),
        });

        if (calc.billedPieceIds.length > 0 && tx.jewelleryPiece) {
          for (const pid of calc.billedPieceIds) {
            await tx.jewelleryPiece.update({
              where: { id: pid },
              data: { pending_invoice_id: created.id },
            });
          }
        }

        await tx.auditLog.create({
          data: {
            user_id: actor.userId,
            action: 'PENDING_INVOICE_PREPARED',
            record_type: 'JewelleryInvoice',
            record_id: created.id,
            new_values: {
              invoiceNumber: created.invoice_number,
              branchId: branch.id,
              customerId,
              sellingCounterOutwardId: counterOutward?.id || null,
              pieceIds: calc.billedPieceIds,
              totalAmount: netPayableTotal,
            },
            reason: `Special-Day PENDING invoice prepared by Sales Executive at ${branch.name}`,
          },
        });

        return created;
      });

      return {
        success: true,
        message: `Pending invoice ${pendingInvoice.invoice_number} submitted for Cashier review and payment.`,
        data: this.formatInvoice(pendingInvoice),
      };
    }

    // Cashier / Manager / Supervisor / Admin Direct Finalization Path
    const { paymentEntries, amountPaid, balanceDue, invoiceStatus } = this.normalizePayments(
      dto,
      netPayableTotal,
    );
    const receiptNumbers: string[] = [];
    for (let i = 0; i < paymentEntries.length; i++) {
      receiptNumbers.push(await this.generateInvoiceReceiptNumber(branch.code, i));
    }

    const createdInvoice = await this.prisma.$transaction(async (tx) => {
      if (counterOutward && typeof (tx as any).$queryRaw === 'function') {
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "SellingCounterOutwardVoucher" WHERE id = ${counterOutward.id} FOR UPDATE`,
        );
        const freshOutward = await tx.sellingCounterOutwardVoucher.findUnique({
          where: { id: counterOutward.id },
          include: { items: true },
        });
        const openStatuses: CounterOutwardStatus[] = [
          CounterOutwardStatus.HANDED_OVER,
          CounterOutwardStatus.PARTIALLY_BILLED,
          CounterOutwardStatus.RETURN_REQUESTED,
        ];
        if (!freshOutward || !openStatuses.includes(freshOutward.status)) {
          throw new ConflictException(
            `Selling Counter Outward ${counterOutward.voucher_number} was already processed`,
          );
        }
        if (freshOutward.items) {
          for (const pid of calc.billedPieceIds) {
            const freshItem = freshOutward.items.find((i: any) => i.piece_id === pid);
            if (
              !freshItem ||
              !freshItem.cashier_receipt_confirmed ||
              freshItem.item_status !== CounterOutwardItemStatus.WITH_CASHIER
            ) {
              throw new ConflictException(
                `Piece '${pid}' is no longer in Cashier custody for billing`,
              );
            }
          }
        }
      }

      if (calc.billedPieceIds.length > 0 && typeof (tx as any).$queryRaw === 'function') {
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "JewelleryPiece" WHERE id IN (${Prisma.join(calc.billedPieceIds)}) FOR UPDATE`,
        );
        const lockedPieces = await tx.jewelleryPiece.findMany({
          where: { id: { in: calc.billedPieceIds } },
        });
        for (const lp of lockedPieces) {
          if (lp.current_status !== PieceStatus.PENDING_BILLING || lp.is_blocked_for_billing) {
            throw new ConflictException(
              `Piece ${lp.barcode || lp.piece_code} is no longer Pending Billing`,
            );
          }
          if (lp.pending_invoice_id) {
            throw new ConflictException(
              `Piece ${lp.barcode || lp.piece_code} is reserved on a PENDING invoice; finalize or cancel that invoice instead`,
            );
          }
        }
      }

      const invoiceNumber = (tx as any).documentSeries
        ? await nextDocumentNumber(tx, DocumentSeriesType.SALES_INVOICE, {
            branchId: branch.id,
            branchCode: branch.code,
          })
        : fallbackInvoiceNumber;

      const discountAppliedNow = calc.typedDiscountTotal > 0;
      const invoice = await tx.jewelleryInvoice.create({
        data: {
          invoice_number: invoiceNumber,
          customer_id: customerId,
          branch_id: branch.id,
          selling_counter_id: counterOutward?.counter_id || null,
          selling_counter_outward_id: counterOutward?.id || null,
          sales_executive_id: salesExecutiveId,
          cashier_id: actor.userId,
          discount_applied_by_id: discountAppliedNow ? actor.userId : null,
          discount_applied_at: discountAppliedNow ? new Date() : null,
          subtotal: calc.subtotal,
          making_charges_total: calc.makingChargesTotal,
          stone_charges_total: calc.stoneChargesTotal,
          discount_amount: calc.discountTotal,
          gst_amount: calc.gstTotal,
          rounding_amount: roundingAmount,
          scheme_id: dto.scheme_id || null,
          scheme_redeemed_amount: schemeRedeemedAmount,
          total_amount: netPayableTotal,
          amount_paid: amountPaid,
          balance_due: balanceDue,
          total_gold_weight_gm: Number(calc.totalGoldWeightGm.toFixed(3)),
          status: invoiceStatus,
          is_finalized: true,
          finalized_at: new Date(),
          request_key: dto.request_key || null,
          remarks: dto.remarks,
          items: { create: calc.computedItems },
          payments: paymentEntries.length
            ? {
                create: paymentEntries.map((p, idx) => ({
                  receipt_number: receiptNumbers[idx],
                  customer_id: customerId,
                  branch_id: branch.id,
                  amount: p.amount,
                  payment_mode: p.payment_mode,
                  transaction_reference: p.transaction_reference || null,
                  payment_status: PaymentStatus.SUCCESSFUL,
                  recorded_by_employee_id: actor.userId,
                  remarks: p.remarks || null,
                })),
              }
            : undefined,
        },
        include: this.invoiceIncludeClause(),
      });

      await this.commitSoldPiecesAndOutward(
        tx,
        actor,
        branch.id,
        invoice,
        counterOutward,
        calc.billedPieceIds,
        calc.computedItems,
        dto.scheme_id,
      );

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'JEWELLERY_INVOICE_CREATED',
          record_type: 'JewelleryInvoice',
          record_id: invoice.id,
          new_values: {
            invoiceNumber: invoice.invoice_number,
            branchId: branch.id,
            customerId,
            sellingCounterOutwardId: counterOutward?.id || null,
            pieceIds: calc.billedPieceIds,
            discountAmount: calc.discountTotal,
            typedChanges: calc.typedChanges as Prisma.InputJsonArray,
            totalAmount: netPayableTotal,
            amountPaid,
          },
          reason: `Invoice finalized at ${branch.name}`,
        },
      });

      return invoice;
    });

    return {
      success: true,
      message: `Invoice ${createdInvoice.invoice_number} finalized successfully.`,
      data: this.formatInvoice(createdInvoice),
    };
  }

  private mapExistingItemsToDto(invoiceItems: any[]): InvoiceItemDto[] {
    return invoiceItems.map((i) => ({
      piece_id: i.piece_id || undefined,
      barcode: i.barcode || undefined,
      product_id: i.product_id || undefined,
      sku: i.sku || undefined,
      item_name: i.item_name,
      category_name: i.category_name || undefined,
      material: i.material,
      purity: i.purity,
      quantity: i.quantity,
      gross_weight_gm: i.gross_weight_gm,
      net_weight_gm: i.net_weight_gm,
      diamond_weight_ct: i.diamond_weight_ct,
      rate_per_gm: i.rate_per_gm,
      making_charge: i.making_charge,
      stone_charge: i.stone_charge,
      discount_amount: savedDiscountInput(i),
      gst_rate: i.gst_rate,
    }));
  }

  /**
   * Cashier / Manager / Admin updates a PENDING invoice (edits items, discount, or scheme)
   * without finalizing or taking payment yet.
   */
  async updatePendingInvoice(
    actor: { userId: string; role: string },
    invoiceId: string,
    dto: UpdatePendingInvoiceDto,
  ) {
    if (actor.role === Role.SALES_EXECUTIVE || actor.role === Role.CUSTOMER) {
      throw new ForbiddenException('Only Cashier, Manager, Supervisor, or Admin can modify pending invoices');
    }

    const existing = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: { branch: true, items: true, discount_applied_by: true },
    });
    if (!existing) {
      throw new NotFoundException(`Invoice '${invoiceId}' not found`);
    }
    if (!isGlobalAdmin(actor.role) && actor.role !== Role.SUPERVISOR) {
      const authorized = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorized && !authorized.includes(existing.branch_id)) {
        throw new ForbiddenException('Access denied: invoice belongs to another branch');
      }
    }
    if (existing.status !== InvoiceStatus.PENDING || existing.is_finalized) {
      throw new ConflictException(
        `Invoice ${existing.invoice_number} is already ${existing.status} and cannot be edited as pending`,
      );
    }

    const counterOutward = existing.selling_counter_outward_id
      ? await this.loadValidatedCounterOutward(existing.selling_counter_outward_id, existing.branch_id)
      : null;

    const customerId =
      dto.customer_id || dto.customer_phone
        ? await this.resolveCustomerForInvoice(
            actor,
            existing.branch_id,
            dto.customer_id,
            dto.customer_phone,
            dto.customer_name,
          )
        : existing.customer_id;

    const billingConfig = await this.getBranchBillingConfig(existing.branch_id);
    const itemsInput = dto.items ?? this.mapExistingItemsToDto(existing.items);

    const calc = await this.computeInvoiceLineItems(
      itemsInput,
      existing.branch_id,
      billingConfig,
      counterOutward,
      {
        requireCashierConfirmedCustody: false,
        currentPendingInvoiceId: existing.id,
        savedItems: existing.items,
        overallDiscountPercent: dto.discount_percent,
        actorRole: actor.role,
      },
    );

    this.assertDiscountPolicy(
      actor,
      billingConfig.cashier_max_discount_pct ?? 5,
      calc.preDiscountTotal,
      calc.typedDiscountTotal,
      dto.discount_percent,
      {
        discount_amount: typedDiscountOf(existing.items),
        discount_applied_by_id: existing.discount_applied_by_id,
      },
    );

    const { grossBillTotal, roundingAmount } = calc;

    const nextSchemeId = dto.scheme_id === undefined ? existing.scheme_id : dto.scheme_id;
    const schemeRedeemedAmount = await this.validateSchemeRedemption(
      customerId,
      grossBillTotal,
      nextSchemeId,
      dto.scheme_redeemed_amount ?? (nextSchemeId === existing.scheme_id ? existing.scheme_redeemed_amount : undefined),
    );
    const netPayableTotal = Math.max(0, grossBillTotal - schemeRedeemedAmount);

    const oldPieceIds = existing.items.map((i) => i.piece_id).filter((id): id is string => Boolean(id));
    const newPieceIdSet = new Set(calc.billedPieceIds);
    const removedPieceIds = oldPieceIds.filter((id) => !newPieceIdSet.has(id));
    const lockPieceIds = Array.from(new Set([...oldPieceIds, ...calc.billedPieceIds]));

    const discountChanged =
      dto.discount_percent !== undefined ||
      Math.abs(calc.typedDiscountTotal - typedDiscountOf(existing.items)) >= 0.01;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$queryRaw === 'function') {
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "JewelleryInvoice" WHERE id = ${existing.id} FOR UPDATE`,
        );
        if (lockPieceIds.length > 0) {
          await tx.$queryRaw(
            Prisma.sql`SELECT id FROM "JewelleryPiece" WHERE id IN (${Prisma.join(lockPieceIds)}) FOR UPDATE`,
          );
        }
      }

      if (removedPieceIds.length > 0) {
        for (const pid of removedPieceIds) {
          await tx.jewelleryPiece.update({
            where: { id: pid },
            data: { pending_invoice_id: null },
          });
        }
      }
      if (calc.billedPieceIds.length > 0) {
        const lockedNew = await tx.jewelleryPiece.findMany({
          where: { id: { in: calc.billedPieceIds } },
        });
        for (const lp of lockedNew) {
          if (lp.pending_invoice_id && lp.pending_invoice_id !== existing.id) {
            throw new ConflictException(
              `Piece ${lp.barcode || lp.piece_code} is already reserved on another PENDING invoice`,
            );
          }
          await tx.jewelleryPiece.update({
            where: { id: lp.id },
            data: { pending_invoice_id: existing.id },
          });
        }
      }

      await tx.jewelleryInvoiceItem.deleteMany({ where: { invoice_id: existing.id } });

      const saved = await tx.jewelleryInvoice.update({
        where: { id: existing.id },
        data: {
          customer_id: customerId,
          subtotal: calc.subtotal,
          making_charges_total: calc.makingChargesTotal,
          stone_charges_total: calc.stoneChargesTotal,
          discount_amount: calc.discountTotal,
          discount_applied_by_id: discountChanged
            ? calc.typedDiscountTotal > 0
              ? actor.userId
              : null
            : existing.discount_applied_by_id,
          discount_applied_at: discountChanged
            ? calc.typedDiscountTotal > 0
              ? new Date()
              : null
            : existing.discount_applied_at,
          gst_amount: calc.gstTotal,
          rounding_amount: roundingAmount,
          scheme_id: nextSchemeId || null,
          scheme_redeemed_amount: schemeRedeemedAmount,
          total_amount: netPayableTotal,
          balance_due: netPayableTotal,
          total_gold_weight_gm: Number(calc.totalGoldWeightGm.toFixed(3)),
          remarks: dto.remarks !== undefined ? dto.remarks : existing.remarks,
          items: { create: calc.computedItems },
        },
        include: this.invoiceIncludeClause(),
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'PENDING_INVOICE_UPDATED',
          record_type: 'JewelleryInvoice',
          record_id: existing.id,
          old_values: {
            discountAmount: existing.discount_amount,
            totalAmount: existing.total_amount,
            pieceIds: oldPieceIds,
          },
          new_values: {
            discountAmount: calc.discountTotal,
            typedChanges: calc.typedChanges as Prisma.InputJsonArray,
            totalAmount: netPayableTotal,
            pieceIds: calc.billedPieceIds,
            removedPieceIds,
          },
          reason: `Pending invoice ${existing.invoice_number} updated by ${actor.role}`,
        },
      });

      return saved;
    });

    return {
      success: true,
      message: `Pending invoice ${updated.invoice_number} updated.`,
      data: this.formatInvoice(updated),
    };
  }

  /**
   * Cashier / Manager / Admin reviews optional edits, collects customer payment,
   * verifies Selling Counter Outward receipt custody, and finalizes a PENDING invoice.
   */
  async finalizePendingInvoice(
    actor: { userId: string; role: string },
    invoiceId: string,
    dto: FinalizePendingInvoiceDto,
  ) {
    if (actor.role === Role.SALES_EXECUTIVE || actor.role === Role.CUSTOMER) {
      throw new ForbiddenException('Only Cashier, Manager, Supervisor, or Admin can finalize pending invoices');
    }

    const existing = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: { branch: true, items: true },
    });
    if (!existing) {
      throw new NotFoundException(`Invoice '${invoiceId}' not found`);
    }
    if (!isGlobalAdmin(actor.role) && actor.role !== Role.SUPERVISOR) {
      const authorized = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorized && !authorized.includes(existing.branch_id)) {
        throw new ForbiddenException('Access denied: invoice belongs to another branch');
      }
    }
    if (existing.is_finalized || existing.status !== InvoiceStatus.PENDING) {
      throw new ConflictException(
        `Invoice ${existing.invoice_number} is already ${existing.status}`,
      );
    }

    const counterOutward = existing.selling_counter_outward_id
      ? await this.loadValidatedCounterOutward(existing.selling_counter_outward_id, existing.branch_id)
      : null;

    const customerId =
      dto.customer_id || dto.customer_phone
        ? await this.resolveCustomerForInvoice(
            actor,
            existing.branch_id,
            dto.customer_id,
            dto.customer_phone,
            dto.customer_name,
          )
        : existing.customer_id;

    const billingConfig = await this.getBranchBillingConfig(existing.branch_id);
    const itemsInput = dto.items ?? this.mapExistingItemsToDto(existing.items);

    const calc = await this.computeInvoiceLineItems(
      itemsInput,
      existing.branch_id,
      billingConfig,
      counterOutward,
      {
        requireCashierConfirmedCustody: true,
        currentPendingInvoiceId: existing.id,
        savedItems: existing.items,
        overallDiscountPercent: dto.discount_percent,
        actorRole: actor.role,
      },
    );

    this.assertDiscountPolicy(
      actor,
      billingConfig.cashier_max_discount_pct ?? 5,
      calc.preDiscountTotal,
      calc.typedDiscountTotal,
      dto.discount_percent,
      {
        discount_amount: typedDiscountOf(existing.items),
        discount_applied_by_id: existing.discount_applied_by_id,
      },
    );

    const { grossBillTotal, roundingAmount } = calc;

    const nextSchemeId = dto.scheme_id === undefined ? existing.scheme_id : dto.scheme_id;
    const schemeRedeemedAmount = await this.validateSchemeRedemption(
      customerId,
      grossBillTotal,
      nextSchemeId,
      dto.scheme_redeemed_amount ?? (nextSchemeId === existing.scheme_id ? existing.scheme_redeemed_amount : undefined),
    );
    const netPayableTotal = Math.max(0, grossBillTotal - schemeRedeemedAmount);

    const { paymentEntries, amountPaid, balanceDue, invoiceStatus } = this.normalizePayments(
      dto,
      netPayableTotal,
    );
    const receiptNumbers: string[] = [];
    for (let i = 0; i < paymentEntries.length; i++) {
      receiptNumbers.push(await this.generateInvoiceReceiptNumber(existing.branch.code, i));
    }

    const oldPieceIds = existing.items.map((i) => i.piece_id).filter((id): id is string => Boolean(id));
    const newPieceIdSet = new Set(calc.billedPieceIds);
    const removedPieceIds = oldPieceIds.filter((id) => !newPieceIdSet.has(id));
    const lockPieceIds = Array.from(new Set([...oldPieceIds, ...calc.billedPieceIds]));
    const discountChanged =
      dto.discount_percent !== undefined ||
      Math.abs(calc.typedDiscountTotal - typedDiscountOf(existing.items)) >= 0.01;

    const finalized = await this.prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$queryRaw === 'function') {
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "JewelleryInvoice" WHERE id = ${existing.id} FOR UPDATE`,
        );
      }

      const freshInv = await tx.jewelleryInvoice.findUnique({ where: { id: existing.id } });
      if (!freshInv || freshInv.is_finalized || freshInv.status !== InvoiceStatus.PENDING) {
        throw new ConflictException(`Invoice ${existing.invoice_number} was already processed`);
      }

      if (counterOutward && typeof (tx as any).$queryRaw === 'function') {
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "SellingCounterOutwardVoucher" WHERE id = ${counterOutward.id} FOR UPDATE`,
        );
        const freshOutward = await tx.sellingCounterOutwardVoucher.findUnique({
          where: { id: counterOutward.id },
          include: { items: true },
        });
        for (const pid of calc.billedPieceIds) {
          const freshItem = freshOutward?.items?.find((i: any) => i.piece_id === pid);
          if (
            !freshItem ||
            !freshItem.cashier_receipt_confirmed ||
            freshItem.item_status !== CounterOutwardItemStatus.WITH_CASHIER
          ) {
            throw new ConflictException(
              `Piece '${pid}' must be scanned & confirmed in Cashier custody before finalization`,
            );
          }
        }
      }

      if (lockPieceIds.length > 0 && typeof (tx as any).$queryRaw === 'function') {
        await tx.$queryRaw(
          Prisma.sql`SELECT id FROM "JewelleryPiece" WHERE id IN (${Prisma.join(lockPieceIds)}) FOR UPDATE`,
        );
        const lockedPieces = await tx.jewelleryPiece.findMany({
          where: { id: { in: calc.billedPieceIds } },
        });
        for (const lp of lockedPieces) {
          if (lp.current_status !== PieceStatus.PENDING_BILLING || lp.is_blocked_for_billing) {
            throw new ConflictException(
              `Piece ${lp.barcode || lp.piece_code} is no longer Pending Billing`,
            );
          }
          if (lp.pending_invoice_id && lp.pending_invoice_id !== existing.id) {
            throw new ConflictException(
              `Piece ${lp.barcode || lp.piece_code} is reserved on another PENDING invoice`,
            );
          }
        }
      }

      if (removedPieceIds.length > 0) {
        for (const pid of removedPieceIds) {
          await tx.jewelleryPiece.update({
            where: { id: pid },
            data: { pending_invoice_id: null },
          });
        }
      }

      // The price can also change because the 24-hour hold is over, so the items are always saved again
      await tx.jewelleryInvoiceItem.deleteMany({ where: { invoice_id: existing.id } });

      const invoice = await tx.jewelleryInvoice.update({
        where: { id: existing.id },
        data: {
          customer_id: customerId,
          cashier_id: actor.userId,
          discount_applied_by_id: discountChanged
            ? calc.typedDiscountTotal > 0
              ? actor.userId
              : null
            : existing.discount_applied_by_id,
          discount_applied_at: discountChanged
            ? calc.typedDiscountTotal > 0
              ? new Date()
              : null
            : existing.discount_applied_at,
          subtotal: calc.subtotal,
          making_charges_total: calc.makingChargesTotal,
          stone_charges_total: calc.stoneChargesTotal,
          discount_amount: calc.discountTotal,
          gst_amount: calc.gstTotal,
          rounding_amount: roundingAmount,
          scheme_id: nextSchemeId || null,
          scheme_redeemed_amount: schemeRedeemedAmount,
          total_amount: netPayableTotal,
          amount_paid: amountPaid,
          balance_due: balanceDue,
          total_gold_weight_gm: Number(calc.totalGoldWeightGm.toFixed(3)),
          status: invoiceStatus,
          is_finalized: true,
          finalized_at: new Date(),
          remarks: dto.remarks !== undefined ? dto.remarks : existing.remarks,
          items: { create: calc.computedItems },
          payments: paymentEntries.length
            ? {
                create: paymentEntries.map((p, idx) => ({
                  receipt_number: receiptNumbers[idx],
                  customer_id: customerId,
                  branch_id: existing.branch_id,
                  amount: p.amount,
                  payment_mode: p.payment_mode,
                  transaction_reference: p.transaction_reference || null,
                  payment_status: PaymentStatus.SUCCESSFUL,
                  recorded_by_employee_id: actor.userId,
                  remarks: p.remarks || null,
                })),
              }
            : undefined,
        },
        include: this.invoiceIncludeClause(),
      });

      await this.commitSoldPiecesAndOutward(
        tx,
        actor,
        existing.branch_id,
        invoice,
        counterOutward,
        calc.billedPieceIds,
        calc.computedItems,
        nextSchemeId,
      );

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'PENDING_INVOICE_FINALIZED',
          record_type: 'JewelleryInvoice',
          record_id: invoice.id,
          new_values: {
            invoiceNumber: invoice.invoice_number,
            preparedById: existing.prepared_by_id || existing.sales_executive_id,
            cashierId: actor.userId,
            discountAppliedById: invoice.discount_applied_by_id,
            discountAmount: calc.discountTotal,
            typedChanges: calc.typedChanges as Prisma.InputJsonArray,
            totalAmount: netPayableTotal,
            amountPaid,
            status: invoiceStatus,
            pieceIds: calc.billedPieceIds,
          },
          reason: `Pending invoice finalized by ${actor.role}`,
        },
      });

      return invoice;
    });

    return {
      success: true,
      message: `Pending invoice ${finalized.invoice_number} finalized successfully.`,
      data: this.formatInvoice(finalized),
    };
  }

  /**
   * Cancels an unfinalized PENDING invoice and releases all held piece reservations cleanly.
   */
  async cancelPendingInvoice(
    actor: { userId: string; role: string },
    invoiceId: string,
    dto?: CancelPendingInvoiceDto,
  ) {
    if (actor.role === Role.SALES_EXECUTIVE || actor.role === Role.CUSTOMER) {
      throw new ForbiddenException('Only Cashier, Manager, Supervisor, or Admin can cancel pending invoices');
    }

    const existing = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: { items: true },
    });
    if (!existing) {
      throw new NotFoundException(`Invoice '${invoiceId}' not found`);
    }
    if (!isGlobalAdmin(actor.role) && actor.role !== Role.SUPERVISOR) {
      const authorized = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorized && !authorized.includes(existing.branch_id)) {
        throw new ForbiddenException('Access denied: invoice belongs to another branch');
      }
    }
    if (existing.is_finalized || existing.status !== InvoiceStatus.PENDING) {
      throw new ConflictException(
        `Invoice ${existing.invoice_number} is already ${existing.status}`,
      );
    }

    const pieceIds = existing.items.map((i) => i.piece_id).filter((id): id is string => Boolean(id));
    const reason = dto?.reason?.trim() || 'Cancelled before finalization';
    const cancelledAt = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      if (pieceIds.length > 0 && tx.jewelleryPiece) {
        for (const pid of pieceIds) {
          await tx.jewelleryPiece.update({
            where: { id: pid },
            data: { pending_invoice_id: null },
          });
        }
      }

      const inv = await tx.jewelleryInvoice.update({
        where: { id: existing.id },
        data: {
          status: InvoiceStatus.CANCELLED,
          cancelled_by_id: actor.userId,
          cancelled_at: cancelledAt,
          cancel_reason: reason,
        },
        include: this.invoiceIncludeClause(),
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'PENDING_INVOICE_CANCELLED',
          record_type: 'JewelleryInvoice',
          record_id: existing.id,
          old_values: { status: existing.status, releasedPieceIds: pieceIds },
          new_values: { status: InvoiceStatus.CANCELLED, reason },
          reason,
        },
      });

      return inv;
    });

    return {
      success: true,
      message: `Pending invoice ${updated.invoice_number} cancelled and ${pieceIds.length} piece reservation(s) released.`,
      data: this.formatInvoice(updated),
    };
  }

  /**
   * List invoices:
   * - SUPER_ADMIN / ADMIN / SUPERVISOR: all branches (or filtered by branchId).
   * - MANAGER / SALES_EXECUTIVE / CASHIER: strictly scoped to assigned EmployeeBranch(es).
   */
  /** The bills this person may see, narrowed by branch, customer and status (not by the table's search and filters) */
  private async invoiceScope(actor: { userId: string; role: string }, query: InvoiceQueryDto) {
    const authorizedBranchIds =
      isGlobalAdmin(actor.role) || actor.role === Role.SUPERVISOR
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);
    const where: any = {};

    if (authorizedBranchIds !== null) {
      if (query.branchId && !authorizedBranchIds.includes(query.branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch invoices');
      }
      where.branch_id = query.branchId ? query.branchId : { in: authorizedBranchIds };
    } else if (query.branchId) {
      where.branch_id = query.branchId;
    }

    if (query.customerId) {
      where.customer_id = query.customerId;
    }
    if (query.status) {
      where.status = query.status;
    }
    return where;
  }

  /** `scope` plus the search and filters of the CMS table */
  private invoiceTableQuery(scope: any, query: InvoiceQueryDto) {
    return buildTableQuery({
      spec: INVOICE_TABLE,
      filters: parseTableFilters(query.filters, INVOICE_TABLE),
      search: query.search,
      searchBy: INVOICE_SEARCH,
      base: scope,
    });
  }

  async findInvoices(
    actor: { userId: string; role: string },
    query: InvoiceQueryDto,
  ) {
    const scope = await this.invoiceScope(actor, query);
    const tableQuery = this.invoiceTableQuery(scope, query);
    const where = await applyTop(this.prisma.jewelleryInvoice, INVOICE_TABLE, tableQuery);
    const { limit, offset } = listPart(query, { limit: 50, max: 100000 });

    const [total, invoices] = await Promise.all([
      this.prisma.jewelleryInvoice.count({ where }),
      this.prisma.jewelleryInvoice.findMany({
        where,
        take: limit,
        skip: offset,
        orderBy: orderByOf(INVOICE_TABLE, parseSort(query.sort, INVOICE_TABLE), [{ purchased_at: 'desc' }, { id: 'asc' }]),
        include: this.invoiceIncludeClause(),
      }),
    ]);

    return {
      success: true,
      total,
      data: invoices.map((inv) => this.formatInvoice(inv)),
    };
  }

  /**
   * Every value of a choice column of the Bills table, with how many bills have it.
   * The labels are the ones the CMS shows ("Name (CODE)" for a branch).
   */
  async invoiceChoices(actor: { userId: string; role: string }, query: InvoiceQueryDto, column: string) {
    const scope = await this.invoiceScope(actor, query);
    if (column === 'status') {
      const rows = await this.prisma.jewelleryInvoice.groupBy({ by: ['status'], where: scope, _count: { _all: true } });
      return { success: true, data: rows.map((r) => ({ value: r.status, count: r._count._all })) };
    }
    if (column === 'branch') {
      const rows = await this.prisma.jewelleryInvoice.groupBy({ by: ['branch_id'], where: scope, _count: { _all: true } });
      const branches = await this.prisma.branch.findMany({ where: { id: { in: rows.map((r) => r.branch_id) } }, select: { id: true, name: true, code: true } });
      const byId = new Map(branches.map((b) => [b.id, b]));
      return {
        success: true,
        data: rows.flatMap((r) => {
          const b = byId.get(r.branch_id);
          return b ? [{ value: `${b.name} (${b.code})`, count: r._count._all }] : [];
        }),
      };
    }
    if (column === 'sales_executive' || column === 'cashier') {
      const field = column === 'cashier' ? 'cashier_id' : 'sales_executive_id';
      const rows = await this.prisma.jewelleryInvoice.groupBy({
        by: [field],
        where: { AND: [scope, { [field]: { not: null } }] },
        _count: { _all: true },
      });
      const ids = rows.map((r) => r[field] as string);
      const users = await this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
      const byId = new Map(users.map((u) => [u.id, u]));
      return {
        success: true,
        data: rows.flatMap((r) => {
          const u = byId.get(r[field] as string);
          return u ? [{ value: u.name, count: r._count._all }] : [];
        }),
      };
    }
    throw new BadRequestException('Unknown column');
  }

  /** How many bills the table found and what its number columns add up to. The same search and filters as the list. */
  async invoiceTotals(actor: { userId: string; role: string }, query: InvoiceQueryDto) {
    const scope = await this.invoiceScope(actor, query);
    // Cancelled bills are not sales: they are left out of the count and the totals
    const found = await applyTop(this.prisma.jewelleryInvoice, INVOICE_TABLE, this.invoiceTableQuery(scope, query));
    const where = { AND: [found, { status: { not: InvoiceStatus.CANCELLED } }] };
    const columns = Object.entries(INVOICE_TABLE).filter(([, f]) => f.sum);
    const result = await this.prisma.jewelleryInvoice.aggregate({
      where,
      _count: { _all: true },
      _sum: Object.fromEntries(columns.map(([, f]) => [f.sum!, true])),
    });
    const sums: Record<string, number> = {};
    for (const [id, f] of columns) sums[id] = Math.round(((result._sum as any)[f.sum!] ?? 0) * 1000) / 1000;
    return { success: true, count: result._count._all, sums };
  }

  /**
   * Customer: view all own jewellery purchases across every branch.
   */
  async findCustomerPurchases(customerId: string) {
    const invoices = await this.prisma.jewelleryInvoice.findMany({
      where: { customer_id: customerId },
      orderBy: { purchased_at: 'desc' },
      include: this.invoiceIncludeClause(),
    });

    return {
      success: true,
      total: invoices.length,
      data: invoices.map((inv) => this.formatInvoice(inv)),
    };
  }

  async findOne(actor: { userId: string; role: string }, invoiceId: string) {
    const invoice = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: this.invoiceIncludeClause(),
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (actor.role === Role.CUSTOMER) {
      if (invoice.customer_id !== actor.userId) {
        throw new ForbiddenException('Access denied');
      }
    } else if (!isGlobalAdmin(actor.role) && actor.role !== Role.SUPERVISOR) {
      const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorizedBranchIds && !authorizedBranchIds.includes(invoice.branch_id)) {
        throw new ForbiddenException('Access denied to unauthorized branch invoice');
      }
    }

    return {
      success: true,
      data: this.formatInvoice(invoice),
    };
  }

  private renderPdfForInvoice(invoice: any, nextPrintCount: number): Buffer {
    return buildJewelleryInvoicePdf({
      invoiceNumber: invoice.invoice_number,
      purchasedAt: invoice.purchased_at,
      status: invoice.status,
      printCount: nextPrintCount,
      branchName: invoice.branch?.name || 'SARA Branch',
      branchCode: invoice.branch?.code || 'SARA',
      counterName: invoice.selling_counter?.name || null,
      customerName: invoice.customer?.full_name || 'SARA Royal Patron',
      customerPhone: invoice.customer?.phone || '-',
      customerAddress: invoice.customer?.address || null,
      customerPanNumber: invoice.customer?.pan_number || null,
      customerGstNumber: invoice.customer?.gst_number || null,
      salesExecutiveName: invoice.sales_executive?.name || null,
      cashierName: invoice.cashier?.name || null,
      subtotal: invoice.subtotal,
      makingChargesTotal: invoice.making_charges_total,
      stoneChargesTotal: invoice.stone_charges_total,
      discountAmount: invoice.discount_amount,
      gstAmount: invoice.gst_amount,
      roundingAmount: invoice.rounding_amount || 0,
      schemeRedeemedAmount: invoice.scheme_redeemed_amount || 0,
      totalAmount: invoice.total_amount,
      amountPaid: invoice.amount_paid,
      balanceDue: invoice.balance_due,
      totalGoldWeightGm: invoice.total_gold_weight_gm,
      items: (invoice.items || []).map((i: any) => ({
        itemName: i.item_name,
        barcode: i.barcode,
        material: i.material,
        purity: i.purity,
        grossWeightGm: i.gross_weight_gm,
        netWeightGm: i.net_weight_gm,
        ratePerGm: i.rate_per_gm,
        isFixedPrice: Boolean(i.pricing_snapshot?.fixed_price),
        makingCharge: i.making_charge,
        stoneCharge: i.stone_charge,
        discountAmount: i.discount_amount,
        gstRate: i.gst_rate,
        gstAmount: i.gst_amount,
        lineTotal: i.line_total,
      })),
      payments: (invoice.payments || []).map((p: any) => ({
        receiptNumber: p.receipt_number,
        paymentMode: p.payment_mode,
        amount: p.amount,
        transactionReference: p.transaction_reference,
        paidAt: p.paid_at,
      })),
    });
  }

  /**
   * Generates Print / Reprint PDF for an authorized user without changing invoice numbers or amounts.
   */
  async generateInvoicePdf(
    actor: { userId: string; role: string },
    invoiceId: string,
    recordPrint = true,
  ) {
    const res = await this.findOne(actor, invoiceId);
    const invoice = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: this.invoiceIncludeClause(),
    });
    if (!invoice) throw new NotFoundException(`Invoice ${invoiceId} not found`);
    if (
      invoice.is_finalized === false ||
      invoice.status === InvoiceStatus.PENDING ||
      invoice.status === InvoiceStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Official PDF cannot be generated for ${invoice.status} invoice ${invoice.invoice_number}`,
      );
    }

    let printCount = invoice.print_count || 1;
    if (recordPrint && actor.role !== Role.CUSTOMER) {
      const updated = await this.prisma.jewelleryInvoice.update({
        where: { id: invoice.id },
        data: {
          print_count: { increment: 1 },
          last_printed_at: new Date(),
        },
      });
      printCount = updated.print_count;
      await this.prisma.auditLog.create({
        data: {
          user_id: actor.userId,
          action: printCount > 1 ? 'INVOICE_REPRINTED' : 'INVOICE_PRINTED',
          record_type: 'JewelleryInvoice',
          record_id: invoice.id,
          new_values: { invoiceNumber: invoice.invoice_number, printCount },
        },
      });
    }

    const buffer = this.renderPdfForInvoice(invoice, printCount);
    return {
      filename: `${res.data.invoiceNumber}.pdf`,
      printCount,
      buffer,
    };
  }

  /**
   * Public token-gated PDF download used by Meta / SaraCRM when fetching invoice PDF documents.
   */
  async getPdfByWhatsAppToken(mediaToken: string) {
    const attempt = await this.prisma.whatsAppDeliveryAttempt.findUnique({
      where: { media_token: mediaToken },
      include: {
        invoice: { include: this.invoiceIncludeClause() },
      },
    });
    if (!attempt || !attempt.invoice) {
      throw new NotFoundException('Invoice media token not found');
    }

    const buffer = this.renderPdfForInvoice(
      attempt.invoice,
      Math.max(1, attempt.invoice.print_count || 1),
    );
    return {
      filename: `${attempt.invoice.invoice_number}.pdf`,
      buffer,
    };
  }

  /**
   * Triggers WhatsApp invoice delivery via SaraCRM ONLY when requested by customer/cashier.
   */
  async sendInvoiceOnWhatsApp(
    actor: { userId: string; role: string },
    invoiceId: string,
    dto: SendInvoiceWhatsAppDto,
  ) {
    if (!this.whatsappService) {
      throw new BadRequestException('WhatsApp delivery service is unavailable');
    }

    const found = await this.findOne(actor, invoiceId);
    const inv = found.data;
    if (!inv.isFinalized) {
      throw new BadRequestException('WhatsApp invoice delivery requires a finalized invoice');
    }

    const targetPhone = dto.phone?.trim() || inv.customer?.phone;
    if (!targetPhone) {
      throw new BadRequestException('Confirmed customer WhatsApp number is required');
    }

    const attempt = await this.whatsappService.sendInvoicePdf({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerId: inv.customer?.id || null,
      customerName: inv.customer?.fullName || null,
      recipientPhone: targetPhone,
      requestedById: actor.userId,
      totalAmount: inv.totalAmount,
    });

    return {
      success: attempt.status !== WhatsAppDeliveryStatus.FAILED,
      message:
        attempt.status === WhatsAppDeliveryStatus.FAILED
          ? `WhatsApp delivery failed: ${attempt.failure_reason || 'Unknown error'}`
          : `Invoice ${inv.invoiceNumber} ${attempt.status.toLowerCase()} on WhatsApp (${attempt.recipient_phone})`,
      data: attempt,
    };
  }

  /**
   * Retries a confirmed failed WhatsApp send attempt on the exact same finalized invoice.
   */
  async retryInvoiceWhatsApp(
    actor: { userId: string; role: string },
    invoiceId: string,
    attemptId: string,
  ) {
    if (!this.whatsappService) {
      throw new BadRequestException('WhatsApp delivery service is unavailable');
    }

    const found = await this.findOne(actor, invoiceId);
    const prior = await this.prisma.whatsAppDeliveryAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!prior || prior.invoice_id !== invoiceId) {
      throw new NotFoundException(`WhatsApp delivery attempt '${attemptId}' not found`);
    }
    if (prior.status !== WhatsAppDeliveryStatus.FAILED) {
      throw new BadRequestException(
        `Only FAILED WhatsApp attempts can be retried (current status: ${prior.status})`,
      );
    }

    const retryAttempt = await this.whatsappService.sendInvoicePdf(
      {
        invoiceId: found.data.id,
        invoiceNumber: found.data.invoiceNumber,
        customerId: found.data.customer?.id || null,
        customerName: found.data.customer?.fullName || null,
        recipientPhone: prior.recipient_phone,
        requestedById: actor.userId,
        totalAmount: found.data.totalAmount,
      },
      prior.id,
    );

    return {
      success: retryAttempt.status !== WhatsAppDeliveryStatus.FAILED,
      message:
        retryAttempt.status === WhatsAppDeliveryStatus.FAILED
          ? `Retry failed: ${retryAttempt.failure_reason}`
          : `Retry succeeded (${retryAttempt.status}) for ${found.data.invoiceNumber}`,
      data: retryAttempt,
    };
  }

  /**
   * Supervisor-authorized reversal/return linked to the original invoice.
   * Physical item inspection & stock return decision is recorded separately via inspectAndRestockReversal.
   */
  async reverseInvoice(
    actor: { userId: string; role: string },
    invoiceId: string,
    dto: ReverseInvoiceDto,
  ) {
    const invoice = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: { branch: true, items: true, reversals: true },
    });
    if (!invoice) throw new NotFoundException(`Invoice '${invoiceId}' not found`);

    if (!isGlobalAdmin(actor.role) && actor.role !== Role.SUPERVISOR) {
      const authorized = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorized && !authorized.includes(invoice.branch_id)) {
        throw new ForbiddenException('Access denied: invoice belongs to another branch');
      }
    }

    if (
      !invoice.is_finalized ||
      invoice.status === InvoiceStatus.PENDING ||
      invoice.status === InvoiceStatus.CANCELLED ||
      invoice.status === InvoiceStatus.REFUNDED
    ) {
      throw new BadRequestException(
        `Invoice ${invoice.invoice_number} is ${invoice.status} and cannot be reversed`,
      );
    }

    const cfg = await this.getBranchBillingConfig(invoice.branch_id);
    const daysSincePurchase =
      (Date.now() - new Date(invoice.purchased_at).getTime()) / (1000 * 60 * 60 * 24);
    if (cfg.reversal_window_days > 0 && daysSincePurchase > cfg.reversal_window_days) {
      throw new BadRequestException(
        `Invoice reversal window (${cfg.reversal_window_days} days) has expired`,
      );
    }

    const reversalType = (dto.reversal_type || 'RETURN').toUpperCase();
    const nextInvoiceStatus =
      reversalType === 'CANCEL' ? InvoiceStatus.CANCELLED : InvoiceStatus.REFUNDED;

    const reversal = await this.prisma.$transaction(async (tx) => {
      const reversalNumber = await nextDocumentNumber(tx, DocumentSeriesType.INVOICE_REVERSAL, {
        branchId: invoice.branch_id,
        branchCode: invoice.branch.code,
      });

      const rev = await tx.invoiceReversal.create({
        data: {
          reversal_number: reversalNumber,
          invoice_id: invoice.id,
          branch_id: invoice.branch_id,
          reversal_type: reversalType,
          reason: dto.reason.trim(),
          refund_amount: dto.refund_amount ?? invoice.amount_paid,
          approved_by_id: actor.userId,
          restock_decision: RestockDecision.PENDING_INSPECTION,
        },
      });

      await tx.jewelleryInvoice.update({
        where: { id: invoice.id },
        data: { status: nextInvoiceStatus },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'INVOICE_REVERSED',
          record_type: 'JewelleryInvoice',
          record_id: invoice.id,
          new_values: {
            reversalNumber,
            reversalType,
            refundAmount: rev.refund_amount,
            nextInvoiceStatus,
          },
          reason: dto.reason.trim(),
        },
      });

      return rev;
    });

    return {
      success: true,
      message: `Reversal ${reversal.reversal_number} recorded. Record physical item inspection to decide restocking.`,
      data: reversal,
    };
  }

  /**
   * Separate physical inspection & restocking decision after an invoice reversal/return.
   */
  async inspectAndRestockReversal(
    actor: { userId: string; role: string },
    reversalId: string,
    dto: InspectRestockReversalDto,
  ) {
    const reversal = await this.prisma.invoiceReversal.findUnique({
      where: { id: reversalId },
      include: {
        invoice: { include: { items: true } },
      },
    });
    if (!reversal) throw new NotFoundException(`Invoice Reversal '${reversalId}' not found`);
    if (reversal.restock_decision !== RestockDecision.PENDING_INSPECTION) {
      throw new BadRequestException(
        `Physical inspection already finalized (${reversal.restock_decision})`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const pieceIds = reversal.invoice.items
        .map((i) => i.piece_id)
        .filter((id): id is string => Boolean(id));

      if (pieceIds.length > 0) {
        const targetCounterId = dto.counter_id || reversal.invoice.selling_counter_id || null;
        const targetStatus =
          dto.restock_decision === RestockDecision.RESTOCK_TO_COUNTER
            ? PieceStatus.COUNTER_AVAILABLE
            : PieceStatus.DISCREPANCY_HOLD;

        for (const pieceId of pieceIds) {
          await tx.jewelleryPiece.update({
            where: { id: pieceId },
            data: {
              current_status: targetStatus,
              current_branch_id: reversal.branch_id,
              current_counter_id: targetCounterId,
              is_blocked_for_billing: targetStatus === PieceStatus.DISCREPANCY_HOLD,
              block_reason:
                targetStatus === PieceStatus.DISCREPANCY_HOLD
                  ? dto.inspection_note.trim()
                  : null,
              sold_invoice_id: null,
              sold_invoice_item_id: null,
            },
          });

          if (this.stockLedger) {
            await this.stockLedger.recordEntry(tx, {
              pieceId,
              fromStatus: PieceStatus.SOLD,
              toStatus: targetStatus,
              fromBranchId: reversal.branch_id,
              toBranchId: reversal.branch_id,
              toCounterId: targetCounterId,
              voucherType: 'INVOICE_RETURN_INSPECTION',
              voucherId: reversal.id,
              voucherNumber: reversal.reversal_number,
              performedById: actor.userId,
              notes: `${dto.restock_decision}: ${dto.inspection_note.trim()}`,
            });
          }
        }
      }

      const saved = await tx.invoiceReversal.update({
        where: { id: reversal.id },
        data: {
          restock_decision: dto.restock_decision,
          inspected_by_id: actor.userId,
          inspected_at: new Date(),
          inspection_note: dto.inspection_note.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'INVOICE_RETURN_PHYSICAL_INSPECTION',
          record_type: 'InvoiceReversal',
          record_id: reversal.id,
          new_values: { restockDecision: dto.restock_decision },
          reason: dto.inspection_note.trim(),
        },
      });

      return saved;
    });

    return {
      success: true,
      message: `Physical inspection recorded (${updated.restock_decision})`,
      data: updated,
    };
  }

  async recordBalancePayment(
    actor: { userId: string; role: string },
    invoiceId: string,
    dto: RecordInvoicePaymentDto,
  ) {
    const invoice = await this.prisma.jewelleryInvoice.findUnique({
      where: { id: invoiceId },
      include: { branch: true },
    });
    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found`);
    }

    if (!isGlobalAdmin(actor.role) && actor.role !== Role.SUPERVISOR) {
      const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorizedBranchIds && !authorizedBranchIds.includes(invoice.branch_id)) {
        throw new ForbiddenException('Access denied: invoice belongs to another branch');
      }
    }

    if (
      invoice.is_finalized === false ||
      invoice.status === InvoiceStatus.PENDING ||
      invoice.status === InvoiceStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Finalize pending invoice ${invoice.invoice_number} before recording payments`,
      );
    }
    if (invoice.balance_due <= 0 || invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already fully paid');
    }
    if (dto.amount > invoice.balance_due) {
      throw new BadRequestException(
        `Payment (₹${dto.amount}) exceeds remaining balance due (₹${invoice.balance_due})`,
      );
    }

    const receiptNumber = await this.generateInvoiceReceiptNumber(invoice.branch.code);
    const nextPaid = invoice.amount_paid + dto.amount;
    const nextDue = Math.max(0, invoice.total_amount - nextPaid);
    const nextStatus = nextDue <= 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.invoicePayment.create({
        data: {
          receipt_number: receiptNumber,
          invoice_id: invoice.id,
          customer_id: invoice.customer_id,
          branch_id: invoice.branch_id,
          amount: dto.amount,
          payment_mode: dto.payment_mode,
          transaction_reference: dto.transaction_reference || null,
          payment_status: PaymentStatus.SUCCESSFUL,
          recorded_by_employee_id: actor.userId,
          remarks: dto.remarks || null,
        },
      });

      const inv = await tx.jewelleryInvoice.update({
        where: { id: invoice.id },
        data: {
          amount_paid: nextPaid,
          balance_due: nextDue,
          status: nextStatus,
        },
        include: this.invoiceIncludeClause(),
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'INVOICE_BALANCE_PAYMENT',
          record_type: 'JewelleryInvoice',
          record_id: invoice.id,
          new_values: { receiptNumber, amount: dto.amount, nextDue, nextStatus },
          reason: `Balance payment recorded (${dto.payment_mode})`,
        },
      });

      return inv;
    });

    return {
      success: true,
      message: `Payment of ₹${dto.amount.toLocaleString('en-IN')} recorded (Receipt: ${receiptNumber})`,
      data: this.formatInvoice(updated),
    };
  }
}
