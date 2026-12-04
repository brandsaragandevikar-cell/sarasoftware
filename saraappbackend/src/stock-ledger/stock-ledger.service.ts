import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PieceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  canViewPurchaseCost,
  getAuthorizedBranchIds,
  isGlobalAdmin,
  isSupervisorRole,
} from '../common/utils/branch-access.util';

export interface RecordStockLedgerInput {
  pieceId: string;
  fromStatus?: PieceStatus | null;
  toStatus: PieceStatus;
  fromBranchId?: string | null;
  toBranchId?: string | null;
  fromDepartmentId?: string | null;
  toDepartmentId?: string | null;
  fromCounterId?: string | null;
  toCounterId?: string | null;
  voucherType: string;
  voucherId: string;
  voucherNumber: string;
  performedById: string;
  notes?: string | null;
}

@Injectable()
export class StockLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Appends an immutable movement entry to StockLedgerEntry inside an active DB transaction.
   */
  async recordEntry(tx: Prisma.TransactionClient, input: RecordStockLedgerInput) {
    return tx.stockLedgerEntry.create({
      data: {
        piece_id: input.pieceId,
        from_status: input.fromStatus ?? null,
        to_status: input.toStatus,
        from_branch_id: input.fromBranchId ?? null,
        to_branch_id: input.toBranchId ?? null,
        from_department_id: input.fromDepartmentId ?? null,
        to_department_id: input.toDepartmentId ?? null,
        from_counter_id: input.fromCounterId ?? null,
        to_counter_id: input.toCounterId ?? null,
        voucher_type: input.voucherType,
        voucher_id: input.voucherId,
        voucher_number: input.voucherNumber,
        performed_by_id: input.performedById,
        notes: input.notes ?? null,
      },
    });
  }

  /**
   * Serializes a piece while hiding purchase cost from unauthorized roles.
   */
  serializePiece(piece: any, role: string) {
    const includeCost = canViewPurchaseCost(role);
    return {
      id: piece.id,
      pieceCode: piece.piece_code,
      barcode: piece.barcode,
      barcodeTaggedAt: piece.barcode_tagged_at,
      labelPrintCount: piece.label_print_count,
      purchaseInwardId: piece.purchase_inward_id,
      purchaseInwardLineId: piece.purchase_inward_line_id,
      productId: piece.product_id,
      categoryId: piece.category_id,
      itemName: piece.item_name,
      designCode: piece.design_code,
      material: piece.material,
      purity: piece.purity,
      huid: piece.huid,
      grossWeightGm: piece.gross_weight_gm,
      netGoldWeightGm: piece.net_gold_weight_gm,
      stoneWeightGm: piece.stone_weight_gm,
      diamondWeightCt: piece.diamond_weight_ct,
      actualGrossWeightGm: piece.actual_gross_weight_gm,
      actualNetWeightGm: piece.actual_net_weight_gm,
      actualStoneWeightGm: piece.actual_stone_weight_gm,
      ...(includeCost ? { purchaseCost: piece.purchase_cost } : {}),
      currentStatus: piece.current_status,
      currentBranchId: piece.current_branch_id,
      currentBranch: piece.current_branch || null,
      currentDepartmentId: piece.current_department_id,
      currentDepartment: piece.current_department || null,
      currentCounterId: piece.current_counter_id,
      currentCounter: piece.current_counter || null,
      currentCounterOutwardId: piece.current_counter_outward_id,
      soldInvoiceId: piece.sold_invoice_id,
      isBlockedForDispatch: piece.is_blocked_for_dispatch,
      isBlockedForBilling: piece.is_blocked_for_billing,
      isCatalogReady: Boolean(piece.is_catalog_ready),
      catalogReadyAt: piece.catalog_ready_at || null,
      catalogReadyById: piece.catalog_ready_by_id || null,
      makingChargePct: piece.making_charge_pct ?? null,
      makingChargeFixed: piece.making_charge_fixed ?? null,
      stoneCharge: piece.stone_charge ?? null,
      discrepancyType: piece.discrepancy_type,
      blockReason: piece.block_reason,
      weightCorrectedAt: piece.weight_corrected_at,
      weightCorrectionReason: piece.weight_correction_reason,
      createdAt: piece.created_at,
      updatedAt: piece.updated_at,
    };
  }

  async listPieces(
    actor: { userId: string; role: string },
    query: {
      status?: PieceStatus;
      branchId?: string;
      counterId?: string;
      purchaseInwardId?: string;
      includeSold?: boolean;
      search?: string;
      limit?: number;
    },
  ) {
    const authorizedBranchIds =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.JewelleryPieceWhereInput = {};

    if (authorizedBranchIds !== null) {
      if (query.branchId && !authorizedBranchIds.includes(query.branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch stock');
      }
      where.current_branch_id = query.branchId ? query.branchId : { in: authorizedBranchIds };
    } else if (query.branchId) {
      where.current_branch_id = query.branchId;
    }

    if (query.status) {
      where.current_status = query.status;
    } else if (!query.includeSold) {
      where.current_status = { not: PieceStatus.SOLD };
    }

    if (query.counterId) {
      where.current_counter_id = query.counterId;
    }
    if (query.purchaseInwardId) {
      where.purchase_inward_id = query.purchaseInwardId;
    }
    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { barcode: { contains: s, mode: 'insensitive' } },
        { piece_code: { contains: s, mode: 'insensitive' } },
        { item_name: { contains: s, mode: 'insensitive' } },
        { huid: { contains: s, mode: 'insensitive' } },
      ];
    }

    const pieces = await this.prisma.jewelleryPiece.findMany({
      where,
      take: query.limit && query.limit > 0 ? Math.min(query.limit, 500) : 200,
      orderBy: [{ updated_at: 'desc' }],
      include: {
        current_branch: { select: { id: true, code: true, name: true } },
        current_department: { select: { id: true, code: true, name: true, type: true } },
        current_counter: { select: { id: true, code: true, name: true } },
      },
    });

    return {
      success: true,
      total: pieces.length,
      data: pieces.map((p) => this.serializePiece(p, actor.role)),
    };
  }

  async getStockSummary(actor: { userId: string; role: string }, branchId?: string) {
    const authorizedBranchIds =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.JewelleryPieceWhereInput = {};
    if (authorizedBranchIds !== null) {
      if (branchId && !authorizedBranchIds.includes(branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch stock');
      }
      where.current_branch_id = branchId ? branchId : { in: authorizedBranchIds };
    } else if (branchId) {
      where.current_branch_id = branchId;
    }

    const grouped = await this.prisma.jewelleryPiece.groupBy({
      by: ['current_status'],
      where,
      _count: { _all: true },
      _sum: {
        gross_weight_gm: true,
        net_gold_weight_gm: true,
      },
    });

    const buckets: Record<string, { pieces: number; grossWeightGm: number; netGoldWeightGm: number }> = {
      MAIN_PURCHASE: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
      MAIN_BARCODE: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
      IN_TRANSIT: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
      COUNTER_AVAILABLE: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
      PENDING_BILLING: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
      DISCREPANCY_HOLD: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
      SOLD: { pieces: 0, grossWeightGm: 0, netGoldWeightGm: 0 },
    };

    for (const row of grouped) {
      buckets[row.current_status] = {
        pieces: row._count._all,
        grossWeightGm: Number((row._sum.gross_weight_gm || 0).toFixed(3)),
        netGoldWeightGm: Number((row._sum.net_gold_weight_gm || 0).toFixed(3)),
      };
    }

    const liveStatuses: PieceStatus[] = [
      PieceStatus.MAIN_PURCHASE,
      PieceStatus.MAIN_BARCODE,
      PieceStatus.IN_TRANSIT,
      PieceStatus.COUNTER_AVAILABLE,
      PieceStatus.PENDING_BILLING,
      PieceStatus.DISCREPANCY_HOLD,
    ];

    const totalLivePieces = liveStatuses.reduce((sum, st) => sum + buckets[st].pieces, 0);
    const totalLiveNetWeightGm = Number(
      liveStatuses.reduce((sum, st) => sum + buckets[st].netGoldWeightGm, 0).toFixed(3),
    );

    return {
      success: true,
      data: {
        totalLivePieces,
        totalLiveNetWeightGm,
        soldPiecesExcludedFromLiveStock: buckets.SOLD.pieces,
        byStatus: buckets,
      },
    };
  }

  async getPieceHistory(actor: { userId: string; role: string }, identifier: string) {
    const clean = identifier.trim();
    const piece = await this.prisma.jewelleryPiece.findFirst({
      where: {
        OR: [{ barcode: clean }, { piece_code: clean }, { id: clean }],
      },
      include: {
        current_branch: { select: { id: true, code: true, name: true } },
        current_department: { select: { id: true, code: true, name: true, type: true } },
        current_counter: { select: { id: true, code: true, name: true } },
        purchase_inward: {
          include: {
            supplier: { select: { id: true, code: true, name: true } },
            branch: { select: { id: true, code: true, name: true } },
          },
        },
        purchase_inward_line: true,
        barcodeInwardItems: {
          include: {
            barcode_inward: { select: { id: true, voucher_number: true, posted_at: true, status: true } },
          },
        },
        barcodeOutwardItems: {
          include: {
            barcode_outward: {
              select: {
                id: true,
                voucher_number: true,
                posted_at: true,
                status: true,
                to_branch: { select: { id: true, code: true, name: true } },
                to_counter: { select: { id: true, code: true, name: true } },
              },
            },
          },
        },
        counterInwardItems: {
          include: {
            counter_inward: {
              select: {
                id: true,
                voucher_number: true,
                posted_at: true,
                status: true,
                branch: { select: { id: true, code: true, name: true } },
                counter: { select: { id: true, code: true, name: true } },
              },
            },
          },
        },
        counterOutwardItems: {
          include: {
            counter_outward: {
              select: {
                id: true,
                voucher_number: true,
                status: true,
                immediate_handover: true,
                handed_over_at: true,
                return_confirmed_at: true,
                billed_invoice_id: true,
              },
            },
          },
        },
        invoiceItems: {
          include: {
            invoice: {
              select: {
                id: true,
                invoice_number: true,
                status: true,
                purchased_at: true,
                total_amount: true,
                branch: { select: { id: true, code: true, name: true } },
              },
            },
          },
        },
        ledgerEntries: {
          orderBy: { created_at: 'asc' },
          include: {
            from_branch: { select: { id: true, code: true, name: true } },
            to_branch: { select: { id: true, code: true, name: true } },
            from_department: { select: { id: true, code: true, name: true } },
            to_department: { select: { id: true, code: true, name: true } },
            from_counter: { select: { id: true, code: true, name: true } },
            to_counter: { select: { id: true, code: true, name: true } },
            performed_by: { select: { id: true, name: true, employee_code: true, role: true } },
          },
        },
      },
    });

    if (!piece) {
      throw new NotFoundException(`Piece '${identifier}' not found`);
    }

    if (!isGlobalAdmin(actor.role) && !isSupervisorRole(actor.role)) {
      const authorizedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      const touchedAuthorized =
        (authorizedBranchIds && authorizedBranchIds.includes(piece.current_branch_id)) ||
        piece.ledgerEntries.some(
          (l) =>
            (l.to_branch_id && authorizedBranchIds?.includes(l.to_branch_id)) ||
            (l.from_branch_id && authorizedBranchIds?.includes(l.from_branch_id)),
        );
      if (!touchedAuthorized) {
        throw new ForbiddenException('Access denied to piece history outside your branch');
      }
    }

    const includeCost = canViewPurchaseCost(actor.role);

    return {
      success: true,
      data: {
        piece: this.serializePiece(piece, actor.role),
        origin: {
          purchaseInwardId: piece.purchase_inward.id,
          purchaseVoucherNumber: piece.purchase_inward.voucher_number,
          supplier: piece.purchase_inward.supplier,
          supplierBillNumber: piece.purchase_inward.supplier_bill_number,
          supplierBillDate: piece.purchase_inward.supplier_bill_date,
          purchaseLineId: piece.purchase_inward_line.id,
          lineNo: piece.purchase_inward_line.line_no,
          ...(includeCost ? { linePurchaseValue: piece.purchase_inward_line.purchase_value } : {}),
        },
        barcodeInwards: piece.barcodeInwardItems.map((i) => ({
          ...i.barcode_inward,
          receivedGrossWeightGm: i.received_gross_weight_gm,
          receivedNetWeightGm: i.received_net_weight_gm,
          hasWeightMismatch: i.has_weight_mismatch,
        })),
        barcodeOutwards: piece.barcodeOutwardItems.map((i) => ({
          ...i.barcode_outward,
          barcodeSnapshot: i.barcode_snapshot,
        })),
        counterInwards: piece.counterInwardItems.map((i) => ({
          ...i.counter_inward,
          receiptStatus: i.receipt_status,
          discrepancyType: i.discrepancy_type,
          discrepancyNote: i.discrepancy_note,
        })),
        counterOutwards: piece.counterOutwardItems.map((i) => ({
          ...i.counter_outward,
          itemStatus: i.item_status,
          cashierReceiptConfirmed: i.cashier_receipt_confirmed,
          cashierReceivedAt: i.cashier_received_at,
          returnReceiptNumber: i.return_receipt_number,
          returnReason: i.return_reason,
          billedInvoiceId: i.billed_invoice_id,
        })),
        invoices: piece.invoiceItems.map((i) => ({
          invoiceItemId: i.id,
          lineTotal: i.line_total,
          ...i.invoice,
        })),
        ledger: piece.ledgerEntries,
      },
    };
  }
}
