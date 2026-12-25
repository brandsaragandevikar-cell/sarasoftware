import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ComponentType,
  DepartmentType,
  DiscrepancyType,
  DocumentSeriesType,
  PieceStatus,
  Prisma,
  Status,
  VoucherStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { fixedLineOf, fixedPriceOf } from '../pricing-engine/fixed-price.util';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { resolveMainHubBranch } from '../common/utils/branch-access.util';
import { nextDocumentNumber } from '../common/utils/document-series.util';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';
import {
  CorrectPieceWeightDto,
  CreateBarcodeInwardDto,
  CreateBarcodeOutwardDto,
  TagPieceDto,
} from './dto/barcode-dept.dto';

function slugifyProduct(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'jewellery-item';
}

@Injectable()
export class BarcodeDeptService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockLedger: StockLedgerService,
    @Optional() private readonly pricingEngine?: PricingEngineService,
  ) {}

  private get pricing(): PricingEngineService {
    return this.pricingEngine ?? new PricingEngineService(this.prisma);
  }

  private buildPieceProductComponents(input: {
    material: string;
    purity: string;
    netWeightGm: number;
    stoneWeightGm: number;
    diamondWeightCt: number;
    makingChargePct: number | null;
    makingChargeFixed: number | null;
    stoneCharge: number;
  }): Prisma.ProductComponentCreateWithoutProductInput[] {
    const components: Prisma.ProductComponentCreateWithoutProductInput[] = [
      {
        component_type: ComponentType.METAL,
        material: input.material,
        purity: input.purity,
        weight: input.netWeightGm,
        weight_unit: 'GM',
        rate_source: `${input.material}_${input.purity}`,
        fixed_charge: 0,
        percentage_charge: 0,
      },
    ];

    if (input.diamondWeightCt > 0) {
      components.push({
        component_type: ComponentType.DIAMOND,
        material: 'DIAMOND',
        weight: input.diamondWeightCt,
        weight_unit: 'CT',
        rate_source: 'DIAMOND',
        fixed_charge: 0,
        percentage_charge: 0,
      });
    }

    if (input.stoneWeightGm > 0 || input.stoneCharge > 0) {
      components.push({
        component_type: ComponentType.STONE,
        material: 'STONE',
        weight: input.stoneWeightGm,
        weight_unit: 'GM',
        fixed_charge: input.stoneCharge,
        percentage_charge: 0,
      });
    }

    if (input.makingChargePct !== null || input.makingChargeFixed !== null) {
      components.push({
        component_type: ComponentType.MAKING,
        material: input.material,
        purity: input.purity,
        weight: input.netWeightGm,
        weight_unit: 'GM',
        fixed_charge: input.makingChargeFixed ?? 0,
        percentage_charge: input.makingChargePct ?? 0,
      });
    }

    return components;
  }

  private async syncCatalogProductForPiece(
    tx: Prisma.TransactionClient,
    piece: {
      id: string;
      piece_code: string;
      product_id?: string | null;
      category_id?: string | null;
      purchase_inward_id?: string;
      purchase_inward_line_id?: string;
      design_code?: string | null;
    },
    barcode: string,
    params: {
      itemName: string;
      material: string;
      purity: string;
      grossWeightGm: number;
      netWeightGm: number;
      stoneWeightGm: number;
      diamondWeightCt: number;
      makingChargePct: number | null;
      makingChargeFixed: number | null;
      stoneCharge: number;
      categoryId?: string | null;
    },
  ): Promise<string | null> {
    const productDelegate = (tx as unknown as {
      product?: {
        findUnique?: (args: unknown) => Promise<{ id: string; metadata?: Prisma.JsonValue; category_id?: string | null; components?: Array<{ component_type: string; purity?: string | null }> } | null>;
        create?: (args: unknown) => Promise<{ id: string }>;
        update?: (args: unknown) => Promise<{ id: string }>;
      };
    }).product;

    if (!productDelegate || typeof productDelegate.create !== 'function') {
      return piece.product_id ?? null;
    }

    const components = this.buildPieceProductComponents({
      material: params.material,
      purity: params.purity,
      netWeightGm: params.netWeightGm,
      stoneWeightGm: params.stoneWeightGm,
      diamondWeightCt: params.diamondWeightCt,
      makingChargePct: params.makingChargePct,
      makingChargeFixed: params.makingChargeFixed,
      stoneCharge: params.stoneCharge,
    });

    const sourceMeta = {
      source_piece_id: piece.id,
      source_piece_code: piece.piece_code,
      source_barcode: barcode,
      purchase_inward_id: piece.purchase_inward_id ?? null,
      purchase_inward_line_id: piece.purchase_inward_line_id ?? null,
      design_code: piece.design_code ?? null,
    };

    const existing = piece.product_id
      ? await productDelegate.findUnique?.({ where: { id: piece.product_id }, include: { components: true } })
      : await productDelegate.findUnique?.({ where: { sku: barcode }, include: { components: true } });

    if (existing && typeof productDelegate.update === 'function') {
      const prevMeta =
        existing.metadata && typeof existing.metadata === 'object' && !Array.isArray(existing.metadata)
          ? (existing.metadata as Record<string, unknown>)
          : {};
      await productDelegate.update({
        where: { id: existing.id },
        data: {
          name: params.itemName,
          gross_weight: params.grossWeightGm,
          net_weight: params.netWeightGm,
          ...(params.categoryId !== undefined ? { category_id: params.categoryId } : {}),
          metadata: { ...prevMeta, ...sourceMeta } as Prisma.InputJsonValue,
          // A Fixed product keeps its price lines; only the weight of the piece is new
          components: fixedLineOf(existing.components)
            ? { updateMany: { where: { component_type: ComponentType.METAL }, data: { weight: params.netWeightGm, weight_unit: 'GM' } } }
            : { deleteMany: {}, create: components },
        },
      });
      return existing.id;
    }

    const baseSlug = `${slugifyProduct(params.itemName)}-${barcode.toLowerCase()}`;
    const slugCollision = await productDelegate.findUnique?.({ where: { slug: baseSlug } });
    const finalSlug = slugCollision ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    const created = await productDelegate.create({
      data: {
        sku: barcode,
        name: params.itemName,
        slug: finalSlug,
        status: Status.DRAFT,
        gross_weight: params.grossWeightGm,
        net_weight: params.netWeightGm,
        category_id: params.categoryId ?? piece.category_id ?? null,
        metadata: sourceMeta as Prisma.InputJsonValue,
        components: {
          create: components,
        },
      },
    });
    return created.id;
  }

  private async lockPieces(tx: Prisma.TransactionClient, pieceIds: string[]) {
    if (pieceIds.length === 0) return;
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM "JewelleryPiece" WHERE id IN (${Prisma.join(pieceIds)}) FOR UPDATE`,
    );
  }

  private async generateUniqueBarcode(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `SG-${year}-`;
    const taggedCount = await tx.jewelleryPiece.count({
      where: { barcode: { startsWith: prefix } },
    });
    let seq = taggedCount + 1;
    for (let i = 0; i < 30; i++) {
      const candidate = `${prefix}${String(seq + i).padStart(6, '0')}`;
      const exists = await tx.jewelleryPiece.findUnique({ where: { barcode: candidate } });
      if (!exists) return candidate;
    }
    return `${prefix}${Date.now().toString().slice(-6)}`;
  }

  // ════════════════════════════════════════════════════════════════════
  // 1. BARCODE INWARD
  // ════════════════════════════════════════════════════════════════════

  async createBarcodeInward(actor: { userId: string; role: string }, dto: CreateBarcodeInwardDto) {
    if (dto.request_key) {
      const existing = await this.prisma.barcodeInwardVoucher.findUnique({
        where: { request_key: dto.request_key },
        include: { items: { include: { piece: true } }, purchase_inward: true, branch: true },
      });
      if (existing) {
        return {
          success: true,
          idempotentReplay: true,
          message: `Barcode Inward ${existing.voucher_number} already processed`,
          data: existing,
        };
      }
    }

    const purchase = await this.prisma.purchaseInwardVoucher.findUnique({
      where: { id: dto.purchase_inward_id },
      include: { pieces: true },
    });
    if (!purchase) {
      throw new NotFoundException(`Purchase Inward '${dto.purchase_inward_id}' not found`);
    }
    if (purchase.status !== VoucherStatus.POSTED) {
      throw new BadRequestException(
        `Purchase Inward ${purchase.voucher_number} must be POSTED before Barcode Inward (current: ${purchase.status})`,
      );
    }

    const pieceIdSet = new Set<string>();
    for (const item of dto.items) {
      if (pieceIdSet.has(item.piece_id)) {
        throw new BadRequestException(`Duplicate piece '${item.piece_id}' in Barcode Inward`);
      }
      pieceIdSet.add(item.piece_id);
      const piece = purchase.pieces.find((p) => p.id === item.piece_id);
      if (!piece) {
        throw new BadRequestException(
          `Piece '${item.piece_id}' does not belong to Purchase Inward ${purchase.voucher_number}`,
        );
      }
      if (piece.current_status !== PieceStatus.MAIN_PURCHASE) {
        throw new BadRequestException(
          `Piece ${piece.piece_code} is already in ${piece.current_status} (expected MAIN_PURCHASE)`,
        );
      }
    }

    const mainHub = await resolveMainHubBranch(this.prisma);
    const barcodeDept = await this.prisma.department.findFirst({
      where: { branch_id: mainHub.id, type: DepartmentType.BARCODE, status: Status.ACTIVE },
    });

    const totalGross = Number(
      dto.items.reduce((s, i) => s + i.received_gross_weight_gm, 0).toFixed(3),
    );
    const totalNet = Number(
      dto.items.reduce((s, i) => s + i.received_net_weight_gm, 0).toFixed(3),
    );

    const createdId = await this.prisma.$transaction(async (tx) => {
      const voucherNumber = await nextDocumentNumber(tx, DocumentSeriesType.BARCODE_INWARD, {
        branchId: mainHub.id,
        branchCode: mainHub.code,
      });

      const voucher = await tx.barcodeInwardVoucher.create({
        data: {
          voucher_number: voucherNumber,
          purchase_inward_id: purchase.id,
          branch_id: mainHub.id,
          department_id: barcodeDept?.id || null,
          status: VoucherStatus.DRAFT,
          total_pieces: dto.items.length,
          total_gross_weight_gm: totalGross,
          total_net_weight_gm: totalNet,
          request_key: dto.request_key || null,
          remarks: dto.remarks?.trim() || null,
          created_by_id: actor.userId,
          items: {
            create: dto.items.map((item) => ({
              piece_id: item.piece_id,
              received_gross_weight_gm: item.received_gross_weight_gm,
              received_net_weight_gm: item.received_net_weight_gm,
              received_stone_weight_gm: item.received_stone_weight_gm ?? 0,
              has_weight_mismatch: Boolean(item.mismatch_note?.trim()),
              mismatch_note: item.mismatch_note?.trim() || null,
            })),
          },
        },
        include: { items: true },
      });

      if (dto.post_now) {
        await this.postBarcodeInwardTx(tx, voucher, actor.userId, mainHub.id, barcodeDept?.id || null);
      }

      return voucher.id;
    });

    const full = await this.getBarcodeInwardById(createdId);
    return {
      success: true,
      message: dto.post_now
        ? `Barcode Inward ${full.data.voucher_number} posted (${full.data.total_pieces} pieces moved to MAIN Barcode)`
        : `Barcode Inward ${full.data.voucher_number} saved as Draft`,
      data: full.data,
    };
  }

  private async postBarcodeInwardTx(
    tx: Prisma.TransactionClient,
    voucher: any,
    actorUserId: string,
    branchId: string,
    departmentId: string | null,
  ) {
    const pieceIds = voucher.items.map((i: any) => i.piece_id);
    await this.lockPieces(tx, pieceIds);

    const pieces = await tx.jewelleryPiece.findMany({ where: { id: { in: pieceIds } } });
    const pieceMap = new Map(pieces.map((p) => [p.id, p]));

    for (const item of voucher.items) {
      const piece = pieceMap.get(item.piece_id);
      if (!piece || piece.current_status !== PieceStatus.MAIN_PURCHASE) {
        throw new ConflictException(
          `Piece ${piece?.piece_code || item.piece_id} is no longer in MAIN_PURCHASE`,
        );
      }

      await tx.jewelleryPiece.update({
        where: { id: piece.id },
        data: {
          current_status: PieceStatus.MAIN_BARCODE,
          current_branch_id: branchId,
          current_department_id: departmentId,
          actual_gross_weight_gm: item.received_gross_weight_gm,
          actual_net_weight_gm: item.received_net_weight_gm,
          actual_stone_weight_gm: item.received_stone_weight_gm,
        },
      });

      await this.stockLedger.recordEntry(tx, {
        pieceId: piece.id,
        fromStatus: PieceStatus.MAIN_PURCHASE,
        toStatus: PieceStatus.MAIN_BARCODE,
        fromBranchId: piece.current_branch_id,
        toBranchId: branchId,
        fromDepartmentId: piece.current_department_id,
        toDepartmentId: departmentId,
        voucherType: 'BARCODE_INWARD',
        voucherId: voucher.id,
        voucherNumber: voucher.voucher_number,
        performedById: actorUserId,
        notes: 'Received into MAIN Barcode Department',
      });
    }

    await tx.barcodeInwardVoucher.update({
      where: { id: voucher.id },
      data: {
        status: VoucherStatus.POSTED,
        posted_by_id: actorUserId,
        posted_at: new Date(),
      },
    });
  }

  async postBarcodeInward(actor: { userId: string }, id: string) {
    const voucher = await this.prisma.barcodeInwardVoucher.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!voucher) throw new NotFoundException(`Barcode Inward '${id}' not found`);
    if (voucher.status === VoucherStatus.POSTED) {
      const full = await this.getBarcodeInwardById(id);
      return { success: true, idempotentReplay: true, data: full.data };
    }
    if (voucher.status !== VoucherStatus.DRAFT) {
      throw new BadRequestException(`Cannot post Barcode Inward in status '${voucher.status}'`);
    }

    await this.prisma.$transaction(async (tx) => {
      await this.postBarcodeInwardTx(
        tx,
        voucher,
        actor.userId,
        voucher.branch_id,
        voucher.department_id,
      );
    });

    const full = await this.getBarcodeInwardById(id);
    return {
      success: true,
      message: `Barcode Inward ${full.data.voucher_number} posted`,
      data: full.data,
    };
  }

  async listBarcodeInwards() {
    const list = await this.prisma.barcodeInwardVoucher.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        purchase_inward: { select: { id: true, voucher_number: true, supplier_bill_number: true } },
        branch: { select: { id: true, code: true, name: true } },
        items: { include: { piece: true } },
      },
    });
    return { success: true, data: list };
  }

  async getBarcodeInwardById(id: string) {
    const voucher = await this.prisma.barcodeInwardVoucher.findUnique({
      where: { id },
      include: {
        purchase_inward: { select: { id: true, voucher_number: true, supplier_bill_number: true } },
        branch: { select: { id: true, code: true, name: true } },
        items: { include: { piece: true } },
      },
    });
    if (!voucher) throw new NotFoundException(`Barcode Inward '${id}' not found`);
    return { success: true, data: voucher };
  }

  // ════════════════════════════════════════════════════════════════════
  // 2. BARCODE TAGGING, REPRINT, WEIGHT CORRECTION & RECONCILIATION
  // ════════════════════════════════════════════════════════════════════

  async listBarcodePieces(actor: { role: string }, status?: PieceStatus) {
    const where: Prisma.JewelleryPieceWhereInput = {
      current_status: status
        ? status
        : { in: [PieceStatus.MAIN_BARCODE, PieceStatus.DISCREPANCY_HOLD] },
    };
    const pieces = await this.prisma.jewelleryPiece.findMany({
      where,
      orderBy: [{ created_at: 'desc' }],
      include: {
        current_branch: { select: { id: true, code: true, name: true } },
        current_department: { select: { id: true, code: true, name: true } },
        purchase_inward: { select: { id: true, voucher_number: true } },
        purchase_inward_line: true,
        catalog_ready_by: { select: { id: true, name: true, employee_code: true } },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            status: true,
            category_id: true,
            collection_id: true,
            category: { select: { id: true, name: true } },
            collection: { select: { id: true, name: true } },
            images: { orderBy: { sort_order: 'asc' }, take: 2 },
            components: true,
            _count: { select: { recommendations: true } },
          },
        },
      },
    });

    const billingCfg = await this.pricing.getBranchBillingConfig(pieces[0]?.current_branch_id);
    const snapshot = await this.pricing.getRatesSnapshot();
    const enrichedPrices =
      pieces.length > 0
        ? await this.pricing.computeLineItemsPricing(
            await Promise.all(
              pieces.map(async (p) => {
                const defaults = await this.pricing.resolvePiecePricingDefaults(p, snapshot);
                return {
                  item_name: p.item_name,
                  material: p.material,
                  purity: p.purity,
                  quantity: 1,
                  net_weight_gm: p.actual_net_weight_gm ?? p.net_gold_weight_gm,
                  gross_weight_gm: p.actual_gross_weight_gm ?? p.gross_weight_gm,
                  stone_weight_gm: p.actual_stone_weight_gm ?? p.stone_weight_gm,
                  diamond_weight_ct: defaults.diamond_weight_ct,
                  making_charge_percent: defaults.making_charge_percent,
                  making_charge_fixed: defaults.making_charge_fixed,
                  stone_charge: defaults.stone_charge,
                  ...(defaults.fixed_price !== undefined ? { auto: { fixed_price: defaults.fixed_price } } : {}),
                  applyDefaultMakingCharge: true,
                };
              }),
            ),
            {
              branchId: pieces[0]?.current_branch_id,
              billingConfig: billingCfg,
            },
          )
        : null;

    return {
      success: true,
      data: pieces.map((p, idx) => ({
        ...this.stockLedger.serializePiece(p, actor.role),
        purchaseVoucherNumber: p.purchase_inward.voucher_number,
        linePiecesCount: p.purchase_inward_line.pieces_count,
        catalogReadyBy: p.catalog_ready_by || null,
        product: p.product || null,
        livePrice: enrichedPrices?.items[idx]?.line_total ?? null,
        priceBreakup: enrichedPrices?.items[idx] ?? null,
      })),
    };
  }

  async tagPiece(actor: { userId: string; role: string }, pieceId: string, dto: TagPieceDto) {
    const piece = await this.prisma.jewelleryPiece.findUnique({ where: { id: pieceId } });
    if (!piece) throw new NotFoundException(`Piece '${pieceId}' not found`);
    if (piece.current_status !== PieceStatus.MAIN_BARCODE) {
      throw new BadRequestException(
        `Piece ${piece.piece_code} must be in MAIN_BARCODE to tag (current: ${piece.current_status})`,
      );
    }
    // A Fixed product keeps its typed price, whatever the piece weighs
    const linkedComponents = piece.product_id
      ? await this.prisma.productComponent?.findMany({ where: { product_id: piece.product_id } })
      : [];
    const fixedPrice = fixedPriceOf(linkedComponents);
    // The label and the product made here carry a price
    if (fixedPrice === undefined) await this.pricing.assertRatesSet([{ material: piece.material || 'GOLD', purity: piece.purity || '22K' }]);

    const tolerance = dto.tolerance_gm ?? 0.02;
    const netDiff = Math.abs(dto.actual_net_weight_gm - piece.net_gold_weight_gm);
    const grossDiff = Math.abs(dto.actual_gross_weight_gm - piece.gross_weight_gm);
    const hasMismatch = netDiff > tolerance || grossDiff > tolerance;

    const effectiveItemName = dto.item_name?.trim() || piece.item_name;
    const effectiveStoneWt = dto.actual_stone_weight_gm ?? piece.stone_weight_gm;
    const effectiveDiamondCt = dto.actual_diamond_weight_ct ?? piece.diamond_weight_ct ?? 0;
    // Left empty, the piece has no making charge of its own and follows the pricing rules
    const effectiveMakingPct = dto.making_charge_pct ?? piece.making_charge_pct ?? null;
    const effectiveMakingFixed = dto.making_charge_fixed ?? piece.making_charge_fixed ?? null;
    const effectiveStoneCharge = dto.stone_charge ?? piece.stone_charge ?? 0;
    const effectiveCategoryId = dto.category_id ?? piece.category_id ?? null;

    let linkedProductId: string | null = piece.product_id ?? null;

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lockPieces(tx, [piece.id]);

      const barcode = piece.barcode
        ? piece.barcode
        : dto.barcode?.trim()
          ? dto.barcode.trim().toUpperCase()
          : await this.generateUniqueBarcode(tx);

      if (!piece.barcode && dto.barcode?.trim()) {
        const collision = await tx.jewelleryPiece.findFirst({
          where: { barcode, id: { not: piece.id } },
        });
        if (collision) {
          throw new ConflictException(`Barcode '${barcode}' is already assigned to another piece`);
        }
      }

      linkedProductId = await this.syncCatalogProductForPiece(tx, piece, barcode, {
        itemName: effectiveItemName,
        material: piece.material || 'GOLD',
        purity: piece.purity || '22K',
        grossWeightGm: dto.actual_gross_weight_gm,
        netWeightGm: dto.actual_net_weight_gm,
        stoneWeightGm: effectiveStoneWt,
        diamondWeightCt: effectiveDiamondCt,
        makingChargePct: effectiveMakingPct,
        makingChargeFixed: effectiveMakingFixed,
        stoneCharge: effectiveStoneCharge,
        categoryId: effectiveCategoryId,
      });

      const mismatchMsg = hasMismatch
        ? dto.mismatch_reason?.trim() ||
          `Weight mismatch: expected net ${piece.net_gold_weight_gm}g / gross ${piece.gross_weight_gm}g, actual net ${dto.actual_net_weight_gm}g / gross ${dto.actual_gross_weight_gm}g`
        : null;

      const saved = await tx.jewelleryPiece.update({
        where: { id: piece.id },
        data: {
          barcode,
          item_name: effectiveItemName,
          barcode_tagged_at: piece.barcode_tagged_at || new Date(),
          barcode_tagged_by_id: piece.barcode_tagged_by_id || actor.userId,
          label_print_count: { increment: 1 },
          actual_gross_weight_gm: dto.actual_gross_weight_gm,
          actual_net_weight_gm: dto.actual_net_weight_gm,
          actual_stone_weight_gm: effectiveStoneWt,
          diamond_weight_ct: effectiveDiamondCt,
          making_charge_pct: effectiveMakingPct,
          making_charge_fixed: effectiveMakingFixed,
          stone_charge: effectiveStoneCharge,
          ...(effectiveCategoryId ? { category_id: effectiveCategoryId } : {}),
          ...(linkedProductId ? { product_id: linkedProductId } : {}),
          ...(dto.huid?.trim() ? { huid: dto.huid.trim() } : {}),
          is_blocked_for_dispatch: hasMismatch,
          discrepancy_type: hasMismatch ? DiscrepancyType.WEIGHT_MISMATCH : DiscrepancyType.NONE,
          block_reason: mismatchMsg,
          current_status: hasMismatch ? PieceStatus.DISCREPANCY_HOLD : PieceStatus.MAIN_BARCODE,
        },
        include: {
          current_branch: { select: { id: true, code: true, name: true } },
          current_department: { select: { id: true, code: true, name: true } },
          product: {
            select: {
              id: true,
              sku: true,
              name: true,
              status: true,
              category_id: true,
              collection_id: true,
            },
          },
        },
      });

      if (hasMismatch) {
        await this.stockLedger.recordEntry(tx, {
          pieceId: piece.id,
          fromStatus: PieceStatus.MAIN_BARCODE,
          toStatus: PieceStatus.DISCREPANCY_HOLD,
          fromBranchId: piece.current_branch_id,
          toBranchId: piece.current_branch_id,
          fromDepartmentId: piece.current_department_id,
          toDepartmentId: piece.current_department_id,
          voucherType: 'BARCODE_TAGGING_HOLD',
          voucherId: piece.id,
          voucherNumber: barcode,
          performedById: actor.userId,
          notes: mismatchMsg,
        });
      }

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: hasMismatch ? 'BARCODE_TAGGED_WITH_WEIGHT_MISMATCH' : 'BARCODE_TAGGED',
          record_type: 'JewelleryPiece',
          record_id: piece.id,
          new_values: {
            barcode,
            productId: linkedProductId,
            actualGross: dto.actual_gross_weight_gm,
            actualNet: dto.actual_net_weight_gm,
            diamondCt: effectiveDiamondCt,
            makingPct: effectiveMakingPct,
            blocked: hasMismatch,
          },
          reason: mismatchMsg,
        },
      });

      return saved;
    });

    this.pricing.invalidateCache();
    let priceBreakup: Awaited<ReturnType<PricingEngineService['computeLineItemsPricing']>> | null = null;
    try {
      priceBreakup = await this.pricing.computeLineItemsPricing(
        [
          {
            item_name: effectiveItemName,
            material: piece.material || 'GOLD',
            purity: piece.purity || '22K',
            quantity: 1,
            net_weight_gm: dto.actual_net_weight_gm,
            gross_weight_gm: dto.actual_gross_weight_gm,
            stone_weight_gm: effectiveStoneWt,
            diamond_weight_ct: effectiveDiamondCt,
            making_charge_percent: effectiveMakingPct ?? undefined,
            making_charge_fixed: effectiveMakingFixed ?? undefined,
            product_id: linkedProductId,
            category_id: effectiveCategoryId,
            stone_charge: effectiveStoneCharge,
            auto_price_diamond: true,
            ...(fixedPrice !== undefined ? { auto: { fixed_price: fixedPrice } } : {}),
            applyDefaultMakingCharge: true,
          },
        ],
        { branchId: piece.current_branch_id, actorRole: actor.role },
      );

      const productModel = (this.prisma as unknown as {
        product?: {
          findUnique?: (args: unknown) => Promise<{ metadata?: Prisma.JsonValue } | null>;
          update?: (args: unknown) => Promise<unknown>;
        };
      }).product;
      if (linkedProductId && productModel && typeof productModel.update === 'function') {
        const existingProd = await productModel.findUnique?.({ where: { id: linkedProductId } });
        const prevMeta =
          existingProd?.metadata &&
          typeof existingProd.metadata === 'object' &&
          !Array.isArray(existingProd.metadata)
            ? (existingProd.metadata as Record<string, unknown>)
            : {};
        await productModel.update({
          where: { id: linkedProductId },
          data: {
            metadata: JSON.parse(
              JSON.stringify({
                ...prevMeta,
                calculated_price: priceBreakup.grossBillTotal,
                price_breakup: priceBreakup.items[0],
                price_synced_at: new Date().toISOString(),
              }),
            ) as Prisma.InputJsonValue,
          },
        });
      }
    } catch {
      // Price snapshot failure must not block barcode persistence
    }

    return {
      success: true,
      blockedForDispatch: hasMismatch,
      message: hasMismatch
        ? `Barcode ${updated.barcode} assigned, but piece is BLOCKED for dispatch due to weight mismatch`
        : `Barcode ${updated.barcode} tagged, linked to catalog draft, and priced via Pricing Engine`,
      data: {
        ...this.stockLedger.serializePiece(updated, actor.role),
        product: (updated as { product?: unknown }).product || null,
        livePrice: priceBreakup?.grossBillTotal ?? null,
        priceBreakup: priceBreakup?.items[0] ?? null,
      },
    };
  }

  async reprintLabel(actor: { userId: string; role: string }, pieceId: string) {
    const piece = await this.prisma.jewelleryPiece.findUnique({ where: { id: pieceId } });
    if (!piece) throw new NotFoundException(`Piece '${pieceId}' not found`);
    if (!piece.barcode) {
      throw new BadRequestException(`Piece ${piece.piece_code} has not been tagged with a barcode yet`);
    }

    const updated = await this.prisma.jewelleryPiece.update({
      where: { id: piece.id },
      data: { label_print_count: { increment: 1 } },
    });

    await this.prisma.auditLog.create({
      data: {
        user_id: actor.userId,
        action: 'BARCODE_LABEL_REPRINTED',
        record_type: 'JewelleryPiece',
        record_id: piece.id,
        new_values: { barcode: updated.barcode, labelPrintCount: updated.label_print_count },
      },
    });

    return {
      success: true,
      message: `Label reprinted for barcode ${updated.barcode} (Print #${updated.label_print_count})`,
      data: {
        pieceId: updated.id,
        pieceCode: updated.piece_code,
        barcode: updated.barcode,
        itemName: updated.item_name,
        purity: updated.purity,
        grossWeightGm: updated.actual_gross_weight_gm ?? updated.gross_weight_gm,
        netGoldWeightGm: updated.actual_net_weight_gm ?? updated.net_gold_weight_gm,
        stoneWeightGm: updated.actual_stone_weight_gm ?? updated.stone_weight_gm,
        huid: updated.huid,
        labelPrintCount: updated.label_print_count,
      },
    };
  }

  async correctWeight(
    actor: { userId: string; role: string },
    pieceId: string,
    dto: CorrectPieceWeightDto,
  ) {
    const piece = await this.prisma.jewelleryPiece.findUnique({ where: { id: pieceId } });
    if (!piece) throw new NotFoundException(`Piece '${pieceId}' not found`);

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lockPieces(tx, [piece.id]);
      const nextStatus =
        piece.current_status === PieceStatus.DISCREPANCY_HOLD && !piece.current_counter_id
          ? PieceStatus.MAIN_BARCODE
          : piece.current_status === PieceStatus.DISCREPANCY_HOLD && piece.current_counter_id
            ? PieceStatus.COUNTER_AVAILABLE
            : piece.current_status;

      const saved = await tx.jewelleryPiece.update({
        where: { id: piece.id },
        data: {
          gross_weight_gm: dto.corrected_gross_weight_gm,
          net_gold_weight_gm: dto.corrected_net_weight_gm,
          stone_weight_gm: dto.corrected_stone_weight_gm ?? piece.stone_weight_gm,
          actual_gross_weight_gm: dto.corrected_gross_weight_gm,
          actual_net_weight_gm: dto.corrected_net_weight_gm,
          actual_stone_weight_gm: dto.corrected_stone_weight_gm ?? piece.stone_weight_gm,
          is_blocked_for_dispatch: false,
          is_blocked_for_billing: false,
          discrepancy_type: DiscrepancyType.NONE,
          block_reason: null,
          weight_corrected_by_id: actor.userId,
          weight_corrected_at: new Date(),
          weight_correction_reason: dto.reason.trim(),
          current_status: nextStatus,
        },
      });

      if (piece.current_status !== nextStatus) {
        await this.stockLedger.recordEntry(tx, {
          pieceId: piece.id,
          fromStatus: piece.current_status,
          toStatus: nextStatus,
          fromBranchId: piece.current_branch_id,
          toBranchId: piece.current_branch_id,
          fromDepartmentId: piece.current_department_id,
          toDepartmentId: piece.current_department_id,
          fromCounterId: piece.current_counter_id,
          toCounterId: piece.current_counter_id,
          voucherType: 'SUPERVISOR_WEIGHT_CORRECTION',
          voucherId: piece.id,
          voucherNumber: piece.barcode || piece.piece_code,
          performedById: actor.userId,
          notes: dto.reason.trim(),
        });
      }

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'PIECE_WEIGHT_CORRECTED',
          record_type: 'JewelleryPiece',
          record_id: piece.id,
          old_values: {
            grossWeightGm: piece.gross_weight_gm,
            netGoldWeightGm: piece.net_gold_weight_gm,
          },
          new_values: {
            grossWeightGm: dto.corrected_gross_weight_gm,
            netGoldWeightGm: dto.corrected_net_weight_gm,
          },
          reason: dto.reason.trim(),
        },
      });

      if (piece.product_id && piece.barcode) {
        await this.syncCatalogProductForPiece(tx, piece, piece.barcode, {
          itemName: piece.item_name,
          material: piece.material || 'GOLD',
          purity: piece.purity || '22K',
          grossWeightGm: dto.corrected_gross_weight_gm,
          netWeightGm: dto.corrected_net_weight_gm,
          stoneWeightGm: dto.corrected_stone_weight_gm ?? piece.stone_weight_gm,
          diamondWeightCt: piece.diamond_weight_ct ?? 0,
          makingChargePct: piece.making_charge_pct ?? null,
          makingChargeFixed: piece.making_charge_fixed ?? null,
          stoneCharge: piece.stone_charge ?? 0,
        });
      }

      return saved;
    });

    this.pricing.invalidateCache();

    return {
      success: true,
      message: `Weight corrected and piece ${updated.barcode || updated.piece_code} unblocked`,
      data: this.stockLedger.serializePiece(updated, actor.role),
    };
  }

  async reconcilePurchaseLine(lineId: string) {
    const line = await this.prisma.purchaseInwardLine.findUnique({
      where: { id: lineId },
      include: { pieces: true, purchase_inward: { select: { voucher_number: true } } },
    });
    if (!line) throw new NotFoundException(`Purchase Inward Line '${lineId}' not found`);

    const sumActualGross = Number(
      line.pieces
        .reduce((s, p) => s + (p.actual_gross_weight_gm ?? p.gross_weight_gm), 0)
        .toFixed(3),
    );
    const sumActualNet = Number(
      line.pieces
        .reduce((s, p) => s + (p.actual_net_weight_gm ?? p.net_gold_weight_gm), 0)
        .toFixed(3),
    );
    const untaggedCount = line.pieces.filter((p) => !p.barcode).length;
    const blockedCount = line.pieces.filter((p) => p.is_blocked_for_dispatch).length;
    const grossVarianceGm = Number((sumActualGross - line.gross_weight_gm).toFixed(3));
    const netVarianceGm = Number((sumActualNet - line.net_gold_weight_gm).toFixed(3));

    return {
      success: true,
      data: {
        lineId: line.id,
        purchaseVoucherNumber: line.purchase_inward.voucher_number,
        itemName: line.item_name,
        expectedPieces: line.pieces_count,
        taggedPieces: line.pieces.length - untaggedCount,
        untaggedPieces: untaggedCount,
        blockedPieces: blockedCount,
        expectedGrossWeightGm: line.gross_weight_gm,
        actualGrossWeightSumGm: sumActualGross,
        grossVarianceGm,
        expectedNetWeightGm: line.net_gold_weight_gm,
        actualNetWeightSumGm: sumActualNet,
        netVarianceGm,
        isReconciled:
          untaggedCount === 0 &&
          blockedCount === 0 &&
          Math.abs(grossVarianceGm) <= 0.05 &&
          Math.abs(netVarianceGm) <= 0.05,
      },
    };
  }

  // ════════════════════════════════════════════════════════════════════
  // 3. BARCODE OUTWARD (DISPATCH TO BRANCH UNIT & SELLING COUNTER)
  // ════════════════════════════════════════════════════════════════════

  async createBarcodeOutward(actor: { userId: string; role: string }, dto: CreateBarcodeOutwardDto) {
    if (dto.request_key) {
      const existing = await this.prisma.barcodeOutwardVoucher.findUnique({
        where: { request_key: dto.request_key },
      });
      if (existing) {
        const full = await this.getBarcodeOutwardById(existing.id);
        return { success: true, idempotentReplay: true, data: full.data };
      }
    }

    const toBranch = await this.prisma.branch.findUnique({ where: { id: dto.to_branch_id } });
    if (!toBranch || toBranch.status !== Status.ACTIVE) {
      throw new BadRequestException('Destination branch is invalid or inactive');
    }

    const toCounter = await this.prisma.sellingCounter.findUnique({
      where: { id: dto.to_counter_id },
    });
    if (!toCounter || toCounter.branch_id !== toBranch.id || toCounter.status !== Status.ACTIVE) {
      throw new BadRequestException('Selected Selling Counter does not belong to destination branch');
    }

    const identifiers = [...(dto.piece_ids || []), ...(dto.barcodes || [])].map((s) => s.trim());
    if (identifiers.length === 0) {
      throw new BadRequestException('At least one piece ID or barcode must be scanned');
    }

    const foundPieces = await this.prisma.jewelleryPiece.findMany({
      where: {
        OR: [{ id: { in: identifiers } }, { barcode: { in: identifiers } }],
      },
      include: {
        product: { select: { id: true, status: true, sku: true, name: true } },
      },
    });
    if (foundPieces.length === 0) {
      throw new NotFoundException('No matching jewellery pieces found for dispatch');
    }

    const uniquePiecesMap = new Map(foundPieces.map((p) => [p.id, p]));
    const pieces = Array.from(uniquePiecesMap.values());
    for (const piece of pieces) {
      if (piece.current_status !== PieceStatus.MAIN_BARCODE) {
        throw new BadRequestException(
          `Piece ${piece.barcode || piece.piece_code} is not in MAIN_BARCODE (current: ${piece.current_status})`,
        );
      }
      if (!piece.barcode) {
        throw new BadRequestException(
          `Piece ${piece.piece_code} must be barcode-tagged before dispatch`,
        );
      }
      if (piece.is_blocked_for_dispatch) {
        throw new BadRequestException(
          `Piece ${piece.barcode} is blocked for dispatch: ${piece.block_reason || 'Weight mismatch'}`,
        );
      }
      if (piece.is_catalog_ready === false) {
        throw new BadRequestException(
          `Piece ${piece.barcode} requires Product Manager catalog enrichment (Category, Collection, Images, Publish) before outward dispatch`,
        );
      }
      if (piece.product && piece.product.status !== Status.ACTIVE) {
        throw new BadRequestException(
          `Linked catalog product '${piece.product.sku}' is '${piece.product.status}'. Product Manager must publish it ACTIVE before dispatch.`,
        );
      }
    }

    const mainHub = await resolveMainHubBranch(this.prisma);
    const barcodeDept = await this.prisma.department.findFirst({
      where: { branch_id: mainHub.id, type: DepartmentType.BARCODE, status: Status.ACTIVE },
    });

    const totalGross = Number(
      pieces.reduce((s, p) => s + (p.actual_gross_weight_gm ?? p.gross_weight_gm), 0).toFixed(3),
    );
    const totalNet = Number(
      pieces.reduce((s, p) => s + (p.actual_net_weight_gm ?? p.net_gold_weight_gm), 0).toFixed(3),
    );

    const createdId = await this.prisma.$transaction(async (tx) => {
      const voucherNumber = await nextDocumentNumber(tx, DocumentSeriesType.BARCODE_OUTWARD, {
        branchId: mainHub.id,
        branchCode: mainHub.code,
      });

      const voucher = await tx.barcodeOutwardVoucher.create({
        data: {
          voucher_number: voucherNumber,
          from_branch_id: mainHub.id,
          from_department_id: barcodeDept?.id || null,
          to_branch_id: toBranch.id,
          to_counter_id: toCounter.id,
          status: VoucherStatus.DRAFT,
          total_pieces: pieces.length,
          total_gross_weight_gm: totalGross,
          total_net_weight_gm: totalNet,
          request_key: dto.request_key || null,
          remarks: dto.remarks?.trim() || null,
          created_by_id: actor.userId,
          items: {
            create: pieces.map((p) => ({
              piece_id: p.id,
              barcode_snapshot: p.barcode!,
              gross_weight_gm: p.actual_gross_weight_gm ?? p.gross_weight_gm,
              net_gold_weight_gm: p.actual_net_weight_gm ?? p.net_gold_weight_gm,
            })),
          },
        },
        include: { items: true },
      });

      if (dto.post_now) {
        await this.postBarcodeOutwardTx(tx, voucher, actor.userId);
      }

      return voucher.id;
    });

    const full = await this.getBarcodeOutwardById(createdId);
    return {
      success: true,
      message: dto.post_now
        ? `Barcode Outward ${full.data.voucher_number} dispatched to ${toBranch.name}`
        : `Barcode Outward ${full.data.voucher_number} saved as Draft`,
      data: full.data,
    };
  }

  private async postBarcodeOutwardTx(
    tx: Prisma.TransactionClient,
    voucher: any,
    actorUserId: string,
  ) {
    const pieceIds = voucher.items.map((i: any) => i.piece_id);
    await this.lockPieces(tx, pieceIds);

    const pieces = await tx.jewelleryPiece.findMany({
      where: { id: { in: pieceIds } },
      include: { product: { select: { id: true, status: true, sku: true } } },
    });
    const pieceMap = new Map(pieces.map((p) => [p.id, p]));

    for (const item of voucher.items) {
      const piece = pieceMap.get(item.piece_id);
      if (!piece || piece.current_status !== PieceStatus.MAIN_BARCODE) {
        throw new ConflictException(
          `Piece ${item.barcode_snapshot} is no longer available in MAIN_BARCODE`,
        );
      }
      if (piece.is_blocked_for_dispatch || !piece.barcode) {
        throw new BadRequestException(
          `Piece ${item.barcode_snapshot} is blocked or missing a barcode`,
        );
      }
      if (piece.is_catalog_ready === false || (piece.product && piece.product.status !== Status.ACTIVE)) {
        throw new BadRequestException(
          `Piece ${item.barcode_snapshot} is awaiting Product Manager catalog enrichment before dispatch`,
        );
      }

      await tx.jewelleryPiece.update({
        where: { id: piece.id },
        data: {
          current_status: PieceStatus.IN_TRANSIT,
          current_department_id: null,
          current_counter_id: null,
        },
      });

      await this.stockLedger.recordEntry(tx, {
        pieceId: piece.id,
        fromStatus: PieceStatus.MAIN_BARCODE,
        toStatus: PieceStatus.IN_TRANSIT,
        fromBranchId: voucher.from_branch_id,
        toBranchId: voucher.to_branch_id,
        fromDepartmentId: voucher.from_department_id,
        toCounterId: voucher.to_counter_id,
        voucherType: 'BARCODE_OUTWARD',
        voucherId: voucher.id,
        voucherNumber: voucher.voucher_number,
        performedById: actorUserId,
        notes: `Dispatched to branch ${voucher.to_branch_id} / counter ${voucher.to_counter_id}`,
      });
    }

    await tx.barcodeOutwardVoucher.update({
      where: { id: voucher.id },
      data: {
        status: VoucherStatus.POSTED,
        posted_by_id: actorUserId,
        posted_at: new Date(),
      },
    });
  }

  async postBarcodeOutward(actor: { userId: string }, id: string) {
    const voucher = await this.prisma.barcodeOutwardVoucher.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!voucher) throw new NotFoundException(`Barcode Outward '${id}' not found`);
    if (voucher.status === VoucherStatus.POSTED) {
      const full = await this.getBarcodeOutwardById(id);
      return { success: true, idempotentReplay: true, data: full.data };
    }
    if (voucher.status !== VoucherStatus.DRAFT) {
      throw new BadRequestException(`Cannot post Barcode Outward in status '${voucher.status}'`);
    }

    await this.prisma.$transaction(async (tx) => {
      await this.postBarcodeOutwardTx(tx, voucher, actor.userId);
    });

    const full = await this.getBarcodeOutwardById(id);
    return {
      success: true,
      message: `Barcode Outward ${full.data.voucher_number} dispatched (In Transit)`,
      data: full.data,
    };
  }

  async listBarcodeOutwards(toBranchId?: string, status?: VoucherStatus) {
    const list = await this.prisma.barcodeOutwardVoucher.findMany({
      where: {
        ...(toBranchId ? { to_branch_id: toBranchId } : {}),
        ...(status ? { status } : {}),
      },
      orderBy: { created_at: 'desc' },
      include: {
        from_branch: { select: { id: true, code: true, name: true } },
        to_branch: { select: { id: true, code: true, name: true } },
        to_counter: { select: { id: true, code: true, name: true } },
        items: { include: { piece: true } },
      },
    });
    return { success: true, data: list };
  }

  async getBarcodeOutwardById(id: string) {
    const voucher = await this.prisma.barcodeOutwardVoucher.findUnique({
      where: { id },
      include: {
        from_branch: { select: { id: true, code: true, name: true } },
        to_branch: { select: { id: true, code: true, name: true } },
        to_counter: { select: { id: true, code: true, name: true } },
        created_by: { select: { id: true, name: true, employee_code: true } },
        posted_by: { select: { id: true, name: true, employee_code: true } },
        items: { include: { piece: true } },
      },
    });
    if (!voucher) throw new NotFoundException(`Barcode Outward '${id}' not found`);
    return { success: true, data: voucher };
  }
}
