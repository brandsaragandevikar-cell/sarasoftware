import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DepartmentType,
  DocumentSeriesType,
  PieceStatus,
  Prisma,
  VoucherStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  canViewPurchaseCost,
  resolveMainHubBranch,
} from '../common/utils/branch-access.util';
import { nextDocumentNumber } from '../common/utils/document-series.util';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';
import {
  CreatePurchaseInwardDto,
  ReverseVoucherDto,
} from './dto/purchase-inward.dto';

function splitEvenly(total: number, count: number, index: number, decimals = 3): number {
  if (count <= 1) return Number(total.toFixed(decimals));
  const factor = Math.pow(10, decimals);
  const perUnit = Math.floor((total / count) * factor) / factor;
  if (index === count - 1) {
    return Number((total - perUnit * (count - 1)).toFixed(decimals));
  }
  return perUnit;
}

@Injectable()
export class PurchaseInwardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockLedger: StockLedgerService,
  ) {}

  private formatVoucher(voucher: any, role: string) {
    const showCost = canViewPurchaseCost(role);
    const pieces = voucher.pieces || [];
    const acceptedCount = pieces.filter(
      (p: any) => p.current_status !== PieceStatus.MAIN_PURCHASE,
    ).length;
    const remainingCount = pieces.filter(
      (p: any) => p.current_status === PieceStatus.MAIN_PURCHASE,
    ).length;

    return {
      id: voucher.id,
      voucherNumber: voucher.voucher_number,
      status: voucher.status,
      branch: voucher.branch,
      department: voucher.department,
      supplier: voucher.supplier,
      supplierBillNumber: voucher.supplier_bill_number,
      supplierBillDate: voucher.supplier_bill_date,
      totalPieces: voucher.total_pieces,
      totalGrossWeightGm: Number((voucher.total_gross_weight_gm || 0).toFixed(3)),
      totalNetWeightGm: Number((voucher.total_net_weight_gm || 0).toFixed(3)),
      totalStoneWeightGm: Number((voucher.total_stone_weight_gm || 0).toFixed(3)),
      ...(showCost ? { totalPurchaseValue: voucher.total_purchase_value } : {}),
      acceptedByBarcodeCount: acceptedCount,
      remainingInPurchaseCount: remainingCount,
      remarks: voucher.remarks,
      correctionReason: voucher.correction_reason,
      createdBy: voucher.created_by,
      postedBy: voucher.posted_by,
      postedAt: voucher.posted_at,
      createdAt: voucher.created_at,
      lines: (voucher.lines || []).map((line: any) => {
        const linePieces = pieces.filter((p: any) => p.purchase_inward_line_id === line.id);
        return {
          id: line.id,
          lineNo: line.line_no,
          productId: line.product_id,
          categoryId: line.category_id,
          itemName: line.item_name,
          designCode: line.design_code,
          material: line.material,
          purity: line.purity,
          piecesCount: line.pieces_count,
          grossWeightGm: line.gross_weight_gm,
          netGoldWeightGm: line.net_gold_weight_gm,
          stoneWeightGm: line.stone_weight_gm,
          diamondWeightCt: line.diamond_weight_ct,
          huid: line.huid,
          ...(showCost ? { purchaseValue: line.purchase_value } : {}),
          acceptedByBarcodeCount: linePieces.filter(
            (p: any) => p.current_status !== PieceStatus.MAIN_PURCHASE,
          ).length,
          remainingInPurchaseCount: linePieces.filter(
            (p: any) => p.current_status === PieceStatus.MAIN_PURCHASE,
          ).length,
        };
      }),
      pieces: pieces.map((p: any) => this.stockLedger.serializePiece(p, role)),
    };
  }

  private async fetchVoucherOrThrow(id: string) {
    const voucher = await this.prisma.purchaseInwardVoucher.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true, type: true } },
        supplier: true,
        created_by: { select: { id: true, name: true, employee_code: true } },
        posted_by: { select: { id: true, name: true, employee_code: true } },
        lines: { orderBy: { line_no: 'asc' } },
        pieces: {
          orderBy: { piece_code: 'asc' },
          include: {
            current_branch: { select: { id: true, code: true, name: true } },
            current_department: { select: { id: true, code: true, name: true, type: true } },
            current_counter: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });
    if (!voucher) {
      throw new NotFoundException(`Purchase Inward voucher '${id}' not found`);
    }
    return voucher;
  }

  async create(actor: { userId: string; role: string }, dto: CreatePurchaseInwardDto) {
    if (dto.request_key) {
      const existing = await this.prisma.purchaseInwardVoucher.findUnique({
        where: { request_key: dto.request_key },
      });
      if (existing) {
        const full = await this.fetchVoucherOrThrow(existing.id);
        return {
          success: true,
          idempotentReplay: true,
          message: `Purchase Inward ${existing.voucher_number} already processed`,
          data: this.formatVoucher(full, actor.role),
        };
      }
    }

    const supplier = await this.prisma.supplier.findUnique({ where: { id: dto.supplier_id } });
    if (!supplier) {
      throw new NotFoundException(`Supplier '${dto.supplier_id}' not found`);
    }

    const mainHub = dto.branch_id
      ? await this.prisma.branch.findUnique({ where: { id: dto.branch_id } })
      : await resolveMainHubBranch(this.prisma);
    if (!mainHub) {
      throw new NotFoundException('MAIN Gold Hub branch not found');
    }

    const purchaseDept = await this.prisma.department.findFirst({
      where: { branch_id: mainHub.id, type: DepartmentType.PURCHASE, status: 'ACTIVE' },
    });

    for (const line of dto.lines) {
      if (line.net_gold_weight_gm > line.gross_weight_gm && line.gross_weight_gm > 0) {
        throw new BadRequestException(
          `Line '${line.item_name}': net gold weight (${line.net_gold_weight_gm}g) cannot exceed gross weight (${line.gross_weight_gm}g)`,
        );
      }
    }

    const totalPieces = dto.lines.reduce((s, l) => s + l.pieces_count, 0);
    const totalGross = Number(dto.lines.reduce((s, l) => s + l.gross_weight_gm, 0).toFixed(3));
    const totalNet = Number(dto.lines.reduce((s, l) => s + l.net_gold_weight_gm, 0).toFixed(3));
    const totalStone = Number(
      dto.lines.reduce((s, l) => s + (l.stone_weight_gm || 0), 0).toFixed(3),
    );
    const totalValue = Number(
      dto.lines.reduce((s, l) => s + (l.purchase_value || 0), 0).toFixed(2),
    );

    const createdId = await this.prisma.$transaction(async (tx) => {
      const voucherNumber = await nextDocumentNumber(tx, DocumentSeriesType.PURCHASE_INWARD, {
        branchId: mainHub.id,
        branchCode: mainHub.code,
      });

      const voucher = await tx.purchaseInwardVoucher.create({
        data: {
          voucher_number: voucherNumber,
          branch_id: mainHub.id,
          department_id: purchaseDept?.id || null,
          supplier_id: supplier.id,
          supplier_bill_number: dto.supplier_bill_number.trim(),
          supplier_bill_date: new Date(dto.supplier_bill_date),
          status: VoucherStatus.DRAFT,
          total_pieces: totalPieces,
          total_gross_weight_gm: totalGross,
          total_net_weight_gm: totalNet,
          total_stone_weight_gm: totalStone,
          total_purchase_value: totalValue,
          request_key: dto.request_key || null,
          remarks: dto.remarks?.trim() || null,
          created_by_id: actor.userId,
          lines: {
            create: dto.lines.map((line, idx) => ({
              line_no: idx + 1,
              product_id: line.product_id || null,
              category_id: line.category_id || null,
              item_name: line.item_name.trim(),
              design_code: line.design_code?.trim() || null,
              material: (line.material || 'GOLD').toUpperCase(),
              purity: (line.purity || '22K').toUpperCase(),
              pieces_count: line.pieces_count,
              gross_weight_gm: line.gross_weight_gm,
              net_gold_weight_gm: line.net_gold_weight_gm,
              stone_weight_gm: line.stone_weight_gm ?? 0,
              diamond_weight_ct: line.diamond_weight_ct ?? 0,
              huid: line.huid?.trim() || null,
              purchase_value: line.purchase_value ?? 0,
            })),
          },
        },
        include: { lines: { orderBy: { line_no: 'asc' } } },
      });

      if (dto.post_now) {
        await this.postInsideTransaction(tx, voucher, actor.userId, mainHub.id, purchaseDept?.id || null);
      }

      return voucher.id;
    });

    const full = await this.fetchVoucherOrThrow(createdId);
    return {
      success: true,
      message: dto.post_now
        ? `Purchase Inward ${full.voucher_number} posted and ${full.total_pieces} piece(s) added to MAIN Purchase`
        : `Purchase Inward ${full.voucher_number} saved as Draft`,
      data: this.formatVoucher(full, actor.role),
    };
  }

  private async postInsideTransaction(
    tx: Prisma.TransactionClient,
    voucher: any,
    actorUserId: string,
    branchId: string,
    departmentId: string | null,
  ) {
    const existingPiecesCount = await tx.jewelleryPiece.count();
    let seq = existingPiecesCount + 1;

    for (const line of voucher.lines) {
      for (let i = 0; i < line.pieces_count; i++) {
        const pieceCode = `PC-${new Date().getFullYear()}-${String(seq++).padStart(6, '0')}`;
        const gross = splitEvenly(line.gross_weight_gm, line.pieces_count, i, 3);
        const net = splitEvenly(line.net_gold_weight_gm, line.pieces_count, i, 3);
        const stone = splitEvenly(line.stone_weight_gm || 0, line.pieces_count, i, 3);
        const diamond = splitEvenly(line.diamond_weight_ct || 0, line.pieces_count, i, 3);
        const cost = splitEvenly(line.purchase_value || 0, line.pieces_count, i, 2);

        const piece = await tx.jewelleryPiece.create({
          data: {
            piece_code: pieceCode,
            purchase_inward_id: voucher.id,
            purchase_inward_line_id: line.id,
            product_id: line.product_id || null,
            category_id: line.category_id || null,
            item_name: line.item_name,
            design_code: line.design_code || null,
            material: line.material,
            purity: line.purity,
            huid: line.pieces_count === 1 ? line.huid : null,
            gross_weight_gm: gross,
            net_gold_weight_gm: net,
            stone_weight_gm: stone,
            diamond_weight_ct: diamond,
            purchase_cost: cost,
            current_status: PieceStatus.MAIN_PURCHASE,
            current_branch_id: branchId,
            current_department_id: departmentId,
          },
        });

        await this.stockLedger.recordEntry(tx, {
          pieceId: piece.id,
          fromStatus: null,
          toStatus: PieceStatus.MAIN_PURCHASE,
          toBranchId: branchId,
          toDepartmentId: departmentId,
          voucherType: 'PURCHASE_INWARD',
          voucherId: voucher.id,
          voucherNumber: voucher.voucher_number,
          performedById: actorUserId,
          notes: `Purchased from supplier bill ${voucher.supplier_bill_number}`,
        });
      }
    }

    await tx.purchaseInwardVoucher.update({
      where: { id: voucher.id },
      data: {
        status: VoucherStatus.POSTED,
        posted_by_id: actorUserId,
        posted_at: new Date(),
      },
    });
  }

  async postVoucher(actor: { userId: string; role: string }, id: string, requestKey?: string) {
    const voucher = await this.prisma.purchaseInwardVoucher.findUnique({
      where: { id },
      include: { lines: { orderBy: { line_no: 'asc' } } },
    });
    if (!voucher) throw new NotFoundException(`Purchase Inward '${id}' not found`);

    if (voucher.status === VoucherStatus.POSTED) {
      const full = await this.fetchVoucherOrThrow(id);
      return {
        success: true,
        idempotentReplay: true,
        message: `Purchase Inward ${voucher.voucher_number} is already Posted`,
        data: this.formatVoucher(full, actor.role),
      };
    }

    if (voucher.status !== VoucherStatus.DRAFT) {
      throw new BadRequestException(`Cannot post voucher in status '${voucher.status}'`);
    }

    await this.prisma.$transaction(async (tx) => {
      if (requestKey) {
        await tx.purchaseInwardVoucher.update({
          where: { id: voucher.id },
          data: { request_key: requestKey },
        });
      }
      await this.postInsideTransaction(
        tx,
        voucher,
        actor.userId,
        voucher.branch_id,
        voucher.department_id,
      );
      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'PURCHASE_INWARD_POSTED',
          record_type: 'PurchaseInwardVoucher',
          record_id: voucher.id,
          new_values: { voucherNumber: voucher.voucher_number, totalPieces: voucher.total_pieces },
        },
      });
    });

    const full = await this.fetchVoucherOrThrow(id);
    return {
      success: true,
      message: `Purchase Inward ${full.voucher_number} posted (${full.total_pieces} pieces added to MAIN Purchase)`,
      data: this.formatVoucher(full, actor.role),
    };
  }

  async reverseVoucher(
    actor: { userId: string; role: string },
    id: string,
    dto: ReverseVoucherDto,
  ) {
    const voucher = await this.prisma.purchaseInwardVoucher.findUnique({
      where: { id },
      include: { pieces: true },
    });
    if (!voucher) throw new NotFoundException(`Purchase Inward '${id}' not found`);
    if (voucher.status === VoucherStatus.REVERSED) {
      throw new BadRequestException('Purchase Inward is already reversed');
    }

    if (voucher.status === VoucherStatus.DRAFT) {
      await this.prisma.purchaseInwardVoucher.update({
        where: { id },
        data: { status: VoucherStatus.CANCELLED, correction_reason: dto.correction_reason.trim() },
      });
      const full = await this.fetchVoucherOrThrow(id);
      return { success: true, message: 'Draft Purchase Inward cancelled', data: this.formatVoucher(full, actor.role) };
    }

    const movedPiece = voucher.pieces.find((p) => p.current_status !== PieceStatus.MAIN_PURCHASE);
    if (movedPiece) {
      throw new BadRequestException(
        `Cannot reverse Purchase Inward: piece ${movedPiece.piece_code} is currently ${movedPiece.current_status}. Reverse downstream vouchers first.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const piece of voucher.pieces) {
        await tx.jewelleryPiece.update({
          where: { id: piece.id },
          data: {
            is_blocked_for_dispatch: true,
            is_blocked_for_billing: true,
            block_reason: `Purchase reversed: ${dto.correction_reason.trim()}`,
          },
        });
      }
      await tx.purchaseInwardVoucher.update({
        where: { id },
        data: {
          status: VoucherStatus.REVERSED,
          correction_reason: dto.correction_reason.trim(),
        },
      });
      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'PURCHASE_INWARD_REVERSED',
          record_type: 'PurchaseInwardVoucher',
          record_id: id,
          reason: dto.correction_reason.trim(),
        },
      });
    });

    const full = await this.fetchVoucherOrThrow(id);
    return {
      success: true,
      message: `Purchase Inward ${full.voucher_number} reversed`,
      data: this.formatVoucher(full, actor.role),
    };
  }

  async findAll(actor: { userId: string; role: string }, status?: VoucherStatus) {
    const vouchers = await this.prisma.purchaseInwardVoucher.findMany({
      where: status ? { status } : undefined,
      orderBy: { created_at: 'desc' },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        supplier: true,
        created_by: { select: { id: true, name: true, employee_code: true } },
        posted_by: { select: { id: true, name: true, employee_code: true } },
        lines: { orderBy: { line_no: 'asc' } },
        pieces: {
          select: { id: true, purchase_inward_line_id: true, current_status: true },
        },
      },
    });

    return {
      success: true,
      data: vouchers.map((v) => this.formatVoucher(v, actor.role)),
    };
  }

  async findOne(actor: { userId: string; role: string }, id: string) {
    const voucher = await this.fetchVoucherOrThrow(id);
    return {
      success: true,
      data: this.formatVoucher(voucher, actor.role),
    };
  }
}
