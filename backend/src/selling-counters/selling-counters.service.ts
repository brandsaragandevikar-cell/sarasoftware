import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CounterInwardItemStatus,
  CounterOutwardItemStatus,
  CounterOutwardStatus,
  DiscrepancyType,
  DocumentSeriesType,
  PieceStatus,
  Prisma,
  Status,
  VoucherStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  getAuthorizedBranchIds,
  isGlobalAdmin,
  isSupervisorRole,
  resolveAuthorizedBranchId,
} from '../common/utils/branch-access.util';
import { nextDocumentNumber } from '../common/utils/document-series.util';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';
import { deriveCounterOutwardStatus } from './outward-status.util';
import {
  ConfirmCashierReceiptDto,
  ConfirmReturnHandoverDto,
  CreateCounterOutwardDto,
  ReceiveCounterInwardDto,
  ResolveDiscrepancyDto,
  ReturnHandoverDto,
} from './dto/selling-counters.dto';

@Injectable()
export class SellingCountersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stockLedger: StockLedgerService,
  ) {}

  private async lockPieces(tx: Prisma.TransactionClient, pieceIds: string[]) {
    if (pieceIds.length === 0) return;
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM "JewelleryPiece" WHERE id IN (${Prisma.join(pieceIds)}) FOR UPDATE`,
    );
  }

  /**
   * Lists posted Barcode Outward transfers destined for the user's authorized branch(es)
   * that still have IN_TRANSIT or pending pieces.
   */
  async getPendingInwards(
    actor: { userId: string; role: string },
    branchId?: string,
    counterId?: string,
  ) {
    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.BarcodeOutwardVoucherWhereInput = {
      status: VoucherStatus.POSTED,
    };

    if (authorized !== null) {
      if (branchId && !authorized.includes(branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch pending inwards');
      }
      where.to_branch_id = branchId ? branchId : { in: authorized };
    } else if (branchId) {
      where.to_branch_id = branchId;
    }

    if (counterId) {
      where.to_counter_id = counterId;
    }

    const dispatches = await this.prisma.barcodeOutwardVoucher.findMany({
      where,
      orderBy: { posted_at: 'desc' },
      include: {
        from_branch: { select: { id: true, code: true, name: true } },
        to_branch: { select: { id: true, code: true, name: true } },
        to_counter: { select: { id: true, code: true, name: true } },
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
                current_status: true,
                discrepancy_type: true,
                is_blocked_for_billing: true,
              },
            },
          },
        },
        counterInwards: {
          orderBy: { created_at: 'desc' },
          include: { items: true },
        },
      },
    });

    const formatted = dispatches
      .map((d) => {
        const latestInwardItems = new Map<string, any>();
        for (const ci of d.counterInwards) {
          for (const item of ci.items) {
            if (!latestInwardItems.has(item.piece_id) || item.receipt_status !== CounterInwardItemStatus.PENDING) {
              latestInwardItems.set(item.piece_id, item);
            }
          }
        }

        const enrichedItems = d.items.map((item) => {
          const rec = latestInwardItems.get(item.piece_id);
          const status = rec?.receipt_status || CounterInwardItemStatus.PENDING;
          return {
            pieceId: item.piece_id,
            pieceCode: item.piece.piece_code,
            barcode: item.barcode_snapshot,
            itemName: item.piece.item_name,
            material: item.piece.material,
            purity: item.piece.purity,
            grossWeightGm: item.gross_weight_gm,
            netGoldWeightGm: item.net_gold_weight_gm,
            pieceCurrentStatus: item.piece.current_status,
            receiptStatus: status,
            discrepancyType: rec?.discrepancy_type || DiscrepancyType.NONE,
            discrepancyNote: rec?.discrepancy_note || null,
          };
        });

        const receivedCount = enrichedItems.filter(
          (i) => i.receiptStatus === CounterInwardItemStatus.ACCEPTED,
        ).length;
        const discrepancyCount = enrichedItems.filter((i) =>
          [
            CounterInwardItemStatus.MISSING,
            CounterInwardItemStatus.DAMAGED,
            CounterInwardItemStatus.WEIGHT_MISMATCH,
          ].includes(i.receiptStatus),
        ).length;
        const pendingCount = enrichedItems.filter(
          (i) => i.receiptStatus === CounterInwardItemStatus.PENDING,
        ).length;

        return {
          id: d.id,
          voucherNumber: d.voucher_number,
          postedAt: d.posted_at,
          fromBranch: d.from_branch,
          toBranch: d.to_branch,
          toCounter: d.to_counter,
          expectedPieces: d.total_pieces,
          receivedPieces: receivedCount,
          discrepancyPieces: discrepancyCount,
          pendingPieces: pendingCount,
          isFullyClosed: pendingCount === 0 && discrepancyCount === 0,
          items: enrichedItems,
        };
      })
      .filter((d) => !d.isFullyClosed);

    return { success: true, data: formatted };
  }

  /**
   * Receives pieces at a Branch Selling Counter against a MAIN Barcode Outward voucher.
   * Supports partial receipts, rejects wrong-branch and duplicate scans, and records discrepancies on branch hold.
   */
  async receiveCounterInward(
    actor: { userId: string; role: string },
    dto: ReceiveCounterInwardDto,
  ) {
    if (dto.request_key) {
      const existing = await this.prisma.sellingCounterInwardVoucher.findUnique({
        where: { request_key: dto.request_key },
        include: { items: { include: { piece: true } }, branch: true, counter: true, barcode_outward: true },
      });
      if (existing) {
        return { success: true, idempotentReplay: true, data: existing };
      }
    }

    const outward = await this.prisma.barcodeOutwardVoucher.findUnique({
      where: { id: dto.barcode_outward_id },
      include: {
        to_branch: true,
        to_counter: true,
        items: { include: { piece: true } },
        counterInwards: { include: { items: true } },
      },
    });
    if (!outward) {
      throw new NotFoundException(`Barcode Outward '${dto.barcode_outward_id}' not found`);
    }
    if (outward.status !== VoucherStatus.POSTED) {
      throw new BadRequestException(
        `Barcode Outward ${outward.voucher_number} is not Posted (status: ${outward.status})`,
      );
    }

    // Enforce branch assignment: Branch B cannot receive Branch A's dispatch!
    const authorizedBranchId = await resolveAuthorizedBranchId(
      this.prisma,
      actor,
      outward.to_branch_id,
    );
    if (authorizedBranchId !== outward.to_branch_id) {
      throw new ForbiddenException(
        `Access denied: transfer ${outward.voucher_number} belongs to ${outward.to_branch.name}`,
      );
    }

    const targetCounterId = dto.counter_id || outward.to_counter_id;
    const counter = await this.prisma.sellingCounter.findUnique({ where: { id: targetCounterId } });
    if (!counter || counter.branch_id !== outward.to_branch_id) {
      throw new BadRequestException('Selected Selling Counter does not belong to destination branch');
    }

    const acceptedNormalized = dto.accepted_barcodes.map((b) => b.trim().toUpperCase()).filter(Boolean);
    const discrepancies = (dto.discrepancies || []).map((d) => ({
      barcode: d.barcode.trim().toUpperCase(),
      discrepancy_type: d.discrepancy_type,
      received_gross_weight_gm: d.received_gross_weight_gm,
      received_net_weight_gm: d.received_net_weight_gm,
      note: d.note,
    }));

    if (acceptedNormalized.length === 0 && discrepancies.length === 0) {
      throw new BadRequestException('Scan at least one accepted barcode or discrepancy item');
    }

    // Check duplicate scans inside the same request
    const seenInRequest = new Set<string>();
    for (const bc of [...acceptedNormalized, ...discrepancies.map((d) => d.barcode)]) {
      if (seenInRequest.has(bc)) {
        throw new BadRequestException(`Duplicate barcode scan rejected: ${bc}`);
      }
      seenInRequest.add(bc);
    }

    const outwardByBarcode = new Map(
      outward.items.map((item) => [item.barcode_snapshot.toUpperCase(), item]),
    );

    // Build set of pieces already accepted/discrepancy-recorded across previous partial receipts
    const alreadyHandledPieceIds = new Set<string>();
    for (const prior of outward.counterInwards) {
      for (const priorItem of prior.items) {
        if (priorItem.receipt_status !== CounterInwardItemStatus.PENDING) {
          alreadyHandledPieceIds.add(priorItem.piece_id);
        }
      }
    }

    for (const bc of seenInRequest) {
      const match = outwardByBarcode.get(bc);
      if (!match) {
        throw new BadRequestException(
          `Barcode '${bc}' is not part of Barcode Outward ${outward.voucher_number}`,
        );
      }
      if (alreadyHandledPieceIds.has(match.piece_id)) {
        throw new ConflictException(
          `Barcode '${bc}' was already scanned/received in an earlier receipt`,
        );
      }
    }

    const acceptedSet = new Set(acceptedNormalized);
    const discrepancyMap = new Map(discrepancies.map((d) => [d.barcode, d]));

    const voucherId = await this.prisma.$transaction(async (tx) => {
      const pieceIdsToLock = outward.items.map((i) => i.piece_id);
      await this.lockPieces(tx, pieceIdsToLock);

      const voucherNumber = await nextDocumentNumber(tx, DocumentSeriesType.COUNTER_INWARD, {
        branchId: outward.to_branch_id,
        branchCode: outward.to_branch.code,
      });

      let acceptedThisBatch = 0;
      let discrepancyThisBatch = 0;

      const itemsToCreate: Prisma.SellingCounterInwardItemCreateWithoutCounter_inwardInput[] = [];

      for (const outItem of outward.items) {
        const bc = outItem.barcode_snapshot.toUpperCase();
        if (alreadyHandledPieceIds.has(outItem.piece_id)) {
          continue;
        }

        if (acceptedSet.has(bc)) {
          acceptedThisBatch += 1;
          await tx.jewelleryPiece.update({
            where: { id: outItem.piece_id },
            data: {
              current_status: PieceStatus.COUNTER_AVAILABLE,
              current_branch_id: outward.to_branch_id,
              current_counter_id: targetCounterId,
              current_department_id: null,
              is_blocked_for_billing: false,
              discrepancy_type: DiscrepancyType.NONE,
              block_reason: null,
            },
          });

          const productBranchDelegate = (tx as unknown as {
            productBranch?: { upsert?: (args: unknown) => Promise<unknown> };
          }).productBranch;
          if (outItem.piece?.product_id && productBranchDelegate && typeof productBranchDelegate.upsert === 'function') {
            await productBranchDelegate.upsert({
              where: {
                product_id_branch_id: {
                  product_id: outItem.piece.product_id,
                  branch_id: outward.to_branch_id,
                },
              },
              update: {
                stock_quantity: { increment: 1 },
                availability_status: Status.ACTIVE,
              },
              create: {
                product_id: outItem.piece.product_id,
                branch_id: outward.to_branch_id,
                stock_quantity: 1,
                availability_status: Status.ACTIVE,
              },
            });
          }

          await this.stockLedger.recordEntry(tx, {
            pieceId: outItem.piece_id,
            fromStatus: PieceStatus.IN_TRANSIT,
            toStatus: PieceStatus.COUNTER_AVAILABLE,
            fromBranchId: outward.from_branch_id,
            toBranchId: outward.to_branch_id,
            toCounterId: targetCounterId,
            voucherType: 'SELLING_COUNTER_INWARD',
            voucherId: voucherNumber,
            voucherNumber,
            performedById: actor.userId,
            notes: `Accepted at ${outward.to_branch.code} / ${counter.code}`,
          });

          itemsToCreate.push({
            piece: { connect: { id: outItem.piece_id } },
            barcode_snapshot: outItem.barcode_snapshot,
            receipt_status: CounterInwardItemStatus.ACCEPTED,
            received_gross_weight_gm: outItem.gross_weight_gm,
            received_net_weight_gm: outItem.net_gold_weight_gm,
            discrepancy_type: DiscrepancyType.NONE,
            scanned_at: new Date(),
            scanned_by: { connect: { id: actor.userId } },
          });
        } else if (discrepancyMap.has(bc)) {
          discrepancyThisBatch += 1;
          const disc = discrepancyMap.get(bc)!;
          const isPhysicalBranchHold =
            disc.discrepancy_type === DiscrepancyType.DAMAGED ||
            disc.discrepancy_type === DiscrepancyType.WEIGHT_MISMATCH;

          const itemStatus =
            disc.discrepancy_type === DiscrepancyType.MISSING
              ? CounterInwardItemStatus.MISSING
              : disc.discrepancy_type === DiscrepancyType.DAMAGED
                ? CounterInwardItemStatus.DAMAGED
                : CounterInwardItemStatus.WEIGHT_MISMATCH;

          const nextPieceStatus = isPhysicalBranchHold
            ? PieceStatus.DISCREPANCY_HOLD
            : PieceStatus.IN_TRANSIT;

          await tx.jewelleryPiece.update({
            where: { id: outItem.piece_id },
            data: {
              current_status: nextPieceStatus,
              ...(isPhysicalBranchHold
                ? {
                    current_branch_id: outward.to_branch_id,
                    current_counter_id: targetCounterId,
                  }
                : {}),
              is_blocked_for_billing: true,
              discrepancy_type: disc.discrepancy_type,
              block_reason: disc.note?.trim() || `${disc.discrepancy_type} reported on counter inward`,
            },
          });

          await this.stockLedger.recordEntry(tx, {
            pieceId: outItem.piece_id,
            fromStatus: PieceStatus.IN_TRANSIT,
            toStatus: nextPieceStatus,
            fromBranchId: outward.from_branch_id,
            toBranchId: isPhysicalBranchHold ? outward.to_branch_id : outward.to_branch_id,
            toCounterId: isPhysicalBranchHold ? targetCounterId : null,
            voucherType: 'SELLING_COUNTER_INWARD_HOLD',
            voucherId: voucherNumber,
            voucherNumber,
            performedById: actor.userId,
            notes: disc.note?.trim() || `${disc.discrepancy_type} discrepancy recorded`,
          });

          itemsToCreate.push({
            piece: { connect: { id: outItem.piece_id } },
            barcode_snapshot: outItem.barcode_snapshot,
            receipt_status: itemStatus,
            received_gross_weight_gm: disc.received_gross_weight_gm ?? null,
            received_net_weight_gm: disc.received_net_weight_gm ?? null,
            discrepancy_type: disc.discrepancy_type,
            discrepancy_note: disc.note?.trim() || null,
            scanned_at: new Date(),
            scanned_by: { connect: { id: actor.userId } },
          });
        }
      }

      const remainingAfter =
        outward.total_pieces -
        alreadyHandledPieceIds.size -
        acceptedThisBatch -
        discrepancyThisBatch;

      const voucherStatus =
        remainingAfter <= 0 && discrepancyThisBatch === 0
          ? VoucherStatus.POSTED
          : VoucherStatus.PARTIALLY_RECEIVED;

      const created = await tx.sellingCounterInwardVoucher.create({
        data: {
          voucher_number: voucherNumber,
          barcode_outward_id: outward.id,
          branch_id: outward.to_branch_id,
          counter_id: targetCounterId,
          status: voucherStatus,
          expected_pieces: outward.total_pieces - alreadyHandledPieceIds.size,
          accepted_pieces: acceptedThisBatch,
          pending_pieces: Math.max(0, remainingAfter),
          discrepancy_pieces: discrepancyThisBatch,
          request_key: dto.request_key || null,
          remarks: dto.remarks?.trim() || null,
          created_by_id: actor.userId,
          posted_by_id: actor.userId,
          posted_at: new Date(),
          items: { create: itemsToCreate },
        },
      });

      // Update ledger voucherId cleanly with real UUID
      await tx.stockLedgerEntry.updateMany({
        where: { voucher_number: voucherNumber },
        data: { voucher_id: created.id },
      });

      return created.id;
    });

    const full = await this.prisma.sellingCounterInwardVoucher.findUnique({
      where: { id: voucherId },
      include: {
        barcode_outward: { select: { id: true, voucher_number: true } },
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true } },
        items: { include: { piece: true } },
      },
    });

    return {
      success: true,
      message: `Selling Counter Inward ${full?.voucher_number} recorded (${full?.accepted_pieces} accepted, ${full?.pending_pieces} still In Transit)`,
      data: full,
    };
  }

  async resolveDiscrepancy(
    actor: { userId: string; role: string },
    itemId: string,
    dto: ResolveDiscrepancyDto,
  ) {
    const item = await this.prisma.sellingCounterInwardItem.findUnique({
      where: { id: itemId },
      include: { piece: true, counter_inward: true },
    });
    if (!item) throw new NotFoundException(`Counter Inward item '${itemId}' not found`);

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.lockPieces(tx, [item.piece_id]);

      if (dto.action === 'RELEASE_TO_COUNTER') {
        await tx.jewelleryPiece.update({
          where: { id: item.piece_id },
          data: {
            current_status: PieceStatus.COUNTER_AVAILABLE,
            current_branch_id: item.counter_inward.branch_id,
            current_counter_id: item.counter_inward.counter_id,
            is_blocked_for_billing: false,
            discrepancy_type: DiscrepancyType.NONE,
            block_reason: null,
            ...(dto.verified_gross_weight_gm !== undefined
              ? {
                  gross_weight_gm: dto.verified_gross_weight_gm,
                  actual_gross_weight_gm: dto.verified_gross_weight_gm,
                }
              : {}),
            ...(dto.verified_net_weight_gm !== undefined
              ? {
                  net_gold_weight_gm: dto.verified_net_weight_gm,
                  actual_net_weight_gm: dto.verified_net_weight_gm,
                }
              : {}),
          },
        });
        await this.stockLedger.recordEntry(tx, {
          pieceId: item.piece_id,
          fromStatus: item.piece.current_status,
          toStatus: PieceStatus.COUNTER_AVAILABLE,
          fromBranchId: item.piece.current_branch_id,
          toBranchId: item.counter_inward.branch_id,
          toCounterId: item.counter_inward.counter_id,
          voucherType: 'DISCREPANCY_RESOLVED',
          voucherId: item.counter_inward_id,
          voucherNumber: item.counter_inward.voucher_number,
          performedById: actor.userId,
          notes: dto.resolution_note.trim(),
        });
      } else if (dto.action === 'RETURN_TO_MAIN') {
        const barcodeOutward = await tx.barcodeOutwardVoucher.findUnique({
          where: { id: item.counter_inward.barcode_outward_id },
        });
        await tx.jewelleryPiece.update({
          where: { id: item.piece_id },
          data: {
            current_status: PieceStatus.MAIN_BARCODE,
            current_branch_id: barcodeOutward?.from_branch_id || item.piece.current_branch_id,
            current_department_id: barcodeOutward?.from_department_id || null,
            current_counter_id: null,
            is_blocked_for_billing: false,
            is_blocked_for_dispatch: true,
            block_reason: `Returned from branch discrepancy: ${dto.resolution_note.trim()}`,
          },
        });
        await this.stockLedger.recordEntry(tx, {
          pieceId: item.piece_id,
          fromStatus: item.piece.current_status,
          toStatus: PieceStatus.MAIN_BARCODE,
          fromBranchId: item.counter_inward.branch_id,
          toBranchId: barcodeOutward?.from_branch_id || item.piece.current_branch_id,
          toDepartmentId: barcodeOutward?.from_department_id || null,
          voucherType: 'DISCREPANCY_RETURN_MAIN',
          voucherId: item.counter_inward_id,
          voucherNumber: item.counter_inward.voucher_number,
          performedById: actor.userId,
          notes: dto.resolution_note.trim(),
        });
      }

      return tx.sellingCounterInwardItem.update({
        where: { id: item.id },
        data: {
          resolved_by_id: actor.userId,
          resolved_at: new Date(),
          resolution_note: dto.resolution_note.trim(),
          ...(dto.action === 'RELEASE_TO_COUNTER'
            ? { receipt_status: CounterInwardItemStatus.ACCEPTED }
            : {}),
        },
        include: { piece: true },
      });
    });

    return {
      success: true,
      message: `Discrepancy resolved (${dto.action})`,
      data: updated,
    };
  }

  async listCounterInwards(actor: { userId: string; role: string }, branchId?: string) {
    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.SellingCounterInwardVoucherWhereInput = {};
    if (authorized !== null) {
      where.branch_id = branchId && authorized.includes(branchId) ? branchId : { in: authorized };
    } else if (branchId) {
      where.branch_id = branchId;
    }

    const list = await this.prisma.sellingCounterInwardVoucher.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        barcode_outward: { select: { id: true, voucher_number: true } },
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true } },
        items: { include: { piece: true } },
      },
    });
    return { success: true, data: list };
  }

  /**
   * Lists COUNTER_AVAILABLE (unblocked) stock for the Sales Executive's selected branch & counter.
   */
  async getAvailableCounterStock(
    actor: { userId: string; role: string },
    branchId?: string,
    counterId?: string,
  ) {
    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.JewelleryPieceWhereInput = {
      current_status: PieceStatus.COUNTER_AVAILABLE,
      is_blocked_for_billing: false,
    };
    if (authorized !== null) {
      if (branchId && !authorized.includes(branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch counter stock');
      }
      where.current_branch_id = branchId ? branchId : { in: authorized };
    } else if (branchId) {
      where.current_branch_id = branchId;
    }
    if (counterId) {
      where.current_counter_id = counterId;
    }

    const pieces = await this.prisma.jewelleryPiece.findMany({
      where,
      orderBy: [{ item_name: 'asc' }],
      include: {
        current_branch: { select: { id: true, code: true, name: true } },
        current_counter: { select: { id: true, code: true, name: true } },
      },
    });
    return {
      success: true,
      data: pieces.map((p) => this.stockLedger.serializePiece(p, actor.role)),
    };
  }

  /**
   * Selling Counter Outward = Cashier Handover for billing.
   * Transitions pieces COUNTER_AVAILABLE -> PENDING_BILLING.
   */
  async createCounterOutward(actor: { userId: string; role: string }, dto: CreateCounterOutwardDto) {
    if (dto.request_key) {
      const existing = await this.prisma.sellingCounterOutwardVoucher.findUnique({
        where: { request_key: dto.request_key },
        include: { items: { include: { piece: true } }, branch: true, counter: true },
      });
      if (existing) {
        return { success: true, idempotentReplay: true, data: existing };
      }
    }

    const branchId = await resolveAuthorizedBranchId(this.prisma, actor, dto.branch_id);
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    const counter = await this.prisma.sellingCounter.findUnique({ where: { id: dto.counter_id } });
    if (!branch || !counter || counter.branch_id !== branch.id || counter.status !== Status.ACTIVE) {
      throw new BadRequestException('Selected Selling Counter does not belong to authorized branch');
    }

    const identifiers = [...(dto.piece_ids || []), ...(dto.barcodes || [])]
      .map((s) => s.trim())
      .filter(Boolean);
    if (identifiers.length === 0) {
      throw new BadRequestException('At least one piece or barcode must be scanned for handover');
    }

    const foundPieces = await this.prisma.jewelleryPiece.findMany({
      where: { OR: [{ id: { in: identifiers } }, { barcode: { in: identifiers } }] },
    });
    if (foundPieces.length === 0) {
      throw new NotFoundException('No matching jewellery pieces found');
    }

    const uniquePieces = Array.from(new Map(foundPieces.map((p) => [p.id, p])).values());
    const pieceIds = uniquePieces.map((p) => p.id);

    const outwardId = await this.prisma.$transaction(async (tx) => {
      await this.lockPieces(tx, pieceIds);

      const lockedPieces = await tx.jewelleryPiece.findMany({ where: { id: { in: pieceIds } } });
      for (const piece of lockedPieces) {
        if (piece.current_status !== PieceStatus.COUNTER_AVAILABLE) {
          throw new ConflictException(
            `Piece ${piece.barcode || piece.piece_code} is currently ${piece.current_status} and cannot be handed over`,
          );
        }
        if (piece.current_branch_id !== branch.id || piece.current_counter_id !== counter.id) {
          throw new BadRequestException(
            `Piece ${piece.barcode || piece.piece_code} is not located at ${branch.code} / ${counter.code}`,
          );
        }
        if (piece.is_blocked_for_billing) {
          throw new BadRequestException(
            `Piece ${piece.barcode || piece.piece_code} is blocked for billing: ${piece.block_reason || 'Discrepancy Hold'}`,
          );
        }
      }

      const voucherNumber = await nextDocumentNumber(tx, DocumentSeriesType.COUNTER_OUTWARD, {
        branchId: branch.id,
        branchCode: branch.code,
      });

      const totalNet = Number(
        lockedPieces
          .reduce((s, p) => s + (p.actual_net_weight_gm ?? p.net_gold_weight_gm), 0)
          .toFixed(3),
      );

      // Lookup latest accepted counter inward id per piece for provenance
      const inwardLinks = await tx.sellingCounterInwardItem.findMany({
        where: {
          piece_id: { in: pieceIds },
          receipt_status: CounterInwardItemStatus.ACCEPTED,
        },
        orderBy: { created_at: 'desc' },
      });
      const inwardByPiece = new Map<string, string>();
      for (const link of inwardLinks) {
        if (!inwardByPiece.has(link.piece_id)) {
          inwardByPiece.set(link.piece_id, link.counter_inward_id);
        }
      }

      const immediateHandover = dto.immediate_handover !== false;
      const handedOverAt = new Date();
      const itemStatus = immediateHandover
        ? CounterOutwardItemStatus.WITH_CASHIER
        : CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT;

      const outward = await tx.sellingCounterOutwardVoucher.create({
        data: {
          voucher_number: voucherNumber,
          branch_id: branch.id,
          counter_id: counter.id,
          sales_executive_id: actor.userId,
          assigned_cashier_id: dto.assigned_cashier_id || null,
          customer_id: dto.customer_id || null,
          customer_name: dto.customer_name?.trim() || null,
          customer_phone: dto.customer_phone?.trim() || null,
          purpose: 'CASHIER_HANDOVER',
          immediate_handover: immediateHandover,
          status: CounterOutwardStatus.HANDED_OVER,
          total_pieces: lockedPieces.length,
          total_net_weight_gm: totalNet,
          request_key: dto.request_key || null,
          remarks: dto.remarks?.trim() || null,
          items: {
            create: lockedPieces.map((p) => ({
              piece_id: p.id,
              source_counter_inward_id: inwardByPiece.get(p.id) || null,
              barcode_snapshot: p.barcode || p.piece_code,
              item_status: itemStatus,
              cashier_receipt_confirmed: immediateHandover,
              cashier_received_at: immediateHandover ? handedOverAt : null,
              cashier_received_by_id: immediateHandover
                ? dto.assigned_cashier_id || actor.userId
                : null,
            })),
          },
        },
      });

      for (const piece of lockedPieces) {
        await tx.jewelleryPiece.update({
          where: { id: piece.id },
          data: {
            current_status: PieceStatus.PENDING_BILLING,
            current_counter_outward_id: outward.id,
            current_custodian_id: immediateHandover
              ? dto.assigned_cashier_id || actor.userId
              : actor.userId,
          },
        });

        await this.stockLedger.recordEntry(tx, {
          pieceId: piece.id,
          fromStatus: PieceStatus.COUNTER_AVAILABLE,
          toStatus: PieceStatus.PENDING_BILLING,
          fromBranchId: branch.id,
          toBranchId: branch.id,
          fromCounterId: counter.id,
          toCounterId: counter.id,
          voucherType: 'SELLING_COUNTER_OUTWARD',
          voucherId: outward.id,
          voucherNumber: outward.voucher_number,
          performedById: actor.userId,
          notes: immediateHandover
            ? 'Immediate physical handover to Cashier (custody confirmed)'
            : 'Billing reference posted; awaiting Cashier physical receipt scan',
        });
      }

      return outward.id;
    });

    const full = await this.prisma.sellingCounterOutwardVoucher.findUnique({
      where: { id: outwardId },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true } },
        sales_executive: { select: { id: true, name: true, employee_code: true } },
        items: { include: { piece: true } },
      },
    });

    return {
      success: true,
      message: `Counter Outward ${full?.voucher_number} posted (${full?.total_pieces} pieces ${full?.immediate_handover ? 'with Cashier' : 'awaiting Cashier scan'})`,
      data: full,
    };
  }

  async listCounterOutwards(
    actor: { userId: string; role: string },
    branchId?: string,
    status?: CounterOutwardStatus,
  ) {
    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: Prisma.SellingCounterOutwardVoucherWhereInput = {};
    if (authorized !== null) {
      where.branch_id = branchId && authorized.includes(branchId) ? branchId : { in: authorized };
    } else if (branchId) {
      where.branch_id = branchId;
    }
    if (status) {
      where.status = status;
    }

    const list = await this.prisma.sellingCounterOutwardVoucher.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true } },
        sales_executive: { select: { id: true, name: true, employee_code: true } },
        invoices: { select: { id: true, invoice_number: true, status: true, total_amount: true, purchased_at: true } },
        items: { include: { piece: true } },
      },
    });

    return {
      success: true,
      data: list.map((o) => ({
        ...o,
        items: o.items.map((item) => ({
          ...item,
          piece: this.stockLedger.serializePiece(item.piece, actor.role),
        })),
      })),
    };
  }

  async getCounterOutwardById(actor: { userId: string; role: string }, outwardId: string) {
    const outward = await this.prisma.sellingCounterOutwardVoucher.findUnique({
      where: { id: outwardId },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        counter: { select: { id: true, code: true, name: true } },
        sales_executive: { select: { id: true, name: true, employee_code: true } },
        invoices: { select: { id: true, invoice_number: true, status: true, total_amount: true, purchased_at: true } },
        items: { include: { piece: true } },
      },
    });
    if (!outward) throw new NotFoundException(`Counter Outward '${outwardId}' not found`);

    if (!isGlobalAdmin(actor.role) && !isSupervisorRole(actor.role)) {
      const authorized = await getAuthorizedBranchIds(this.prisma, actor);
      if (authorized && !authorized.includes(outward.branch_id)) {
        throw new ForbiddenException('Access denied to unauthorized branch counter outward');
      }
    }

    return {
      success: true,
      data: {
        ...outward,
        items: outward.items.map((item) => ({
          ...item,
          piece: this.stockLedger.serializePiece(item.piece, actor.role),
        })),
      },
    };
  }

  /**
   * Cashier scans physically received pieces from a deferred Selling Counter Outward
   * to take custody (`WITH_CASHIER`) before creating an invoice.
   */
  async confirmCashierReceipt(
    actor: { userId: string; role: string },
    outwardId: string,
    dto: ConfirmCashierReceiptDto,
  ) {
    const outward = await this.prisma.sellingCounterOutwardVoucher.findUnique({
      where: { id: outwardId },
      include: { items: true },
    });
    if (!outward) throw new NotFoundException(`Counter Outward '${outwardId}' not found`);

    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);
    if (authorized && !authorized.includes(outward.branch_id)) {
      throw new ForbiddenException('Access denied to unauthorized branch counter outward');
    }

    const scannedBarcodes = (dto.barcodes || []).map((b) => b.trim().toUpperCase()).filter(Boolean);
    const scannedPieceIds = (dto.piece_ids || []).map((id) => id.trim()).filter(Boolean);
    if (scannedBarcodes.length === 0 && scannedPieceIds.length === 0) {
      throw new BadRequestException('Scan at least one barcode or piece ID to confirm receipt');
    }

    const seenKeys = new Set<string>();
    const targetItems: typeof outward.items = [];

    for (const bc of scannedBarcodes) {
      if (seenKeys.has(`bc:${bc}`)) {
        throw new BadRequestException(`Duplicate barcode scan rejected: ${bc}`);
      }
      seenKeys.add(`bc:${bc}`);
      const found = outward.items.find((i) => i.barcode_snapshot.toUpperCase() === bc);
      if (!found) {
        throw new BadRequestException(
          `Barcode '${bc}' does not belong to Selling Counter Outward ${outward.voucher_number}`,
        );
      }
      targetItems.push(found);
    }

    for (const pid of scannedPieceIds) {
      if (seenKeys.has(`pid:${pid}`)) {
        throw new BadRequestException(`Duplicate piece ID rejected: ${pid}`);
      }
      seenKeys.add(`pid:${pid}`);
      const found = outward.items.find((i) => i.piece_id === pid);
      if (!found) {
        throw new BadRequestException(
          `Piece '${pid}' does not belong to Selling Counter Outward ${outward.voucher_number}`,
        );
      }
      if (!targetItems.some((t) => t.id === found.id)) {
        targetItems.push(found);
      }
    }

    for (const item of targetItems) {
      if (item.item_status === CounterOutwardItemStatus.WITH_CASHIER && item.cashier_receipt_confirmed) {
        throw new ConflictException(`Piece ${item.barcode_snapshot} receipt is already confirmed`);
      }
      if (item.item_status !== CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT) {
        throw new BadRequestException(
          `Cannot confirm Cashier receipt for piece ${item.barcode_snapshot} in status '${item.item_status}'`,
        );
      }
    }

    const targetPieceIds = targetItems.map((i) => i.piece_id);
    const confirmedAt = new Date();

    await this.prisma.$transaction(async (tx) => {
      await this.lockPieces(tx, targetPieceIds);

      for (const item of targetItems) {
        await tx.sellingCounterOutwardItem.update({
          where: { id: item.id },
          data: {
            item_status: CounterOutwardItemStatus.WITH_CASHIER,
            cashier_receipt_confirmed: true,
            cashier_received_at: confirmedAt,
            cashier_received_by_id: actor.userId,
          },
        });

        await tx.jewelleryPiece.update({
          where: { id: item.piece_id },
          data: { current_custodian_id: actor.userId },
        });

        await this.stockLedger.recordEntry(tx, {
          pieceId: item.piece_id,
          fromStatus: PieceStatus.PENDING_BILLING,
          toStatus: PieceStatus.PENDING_BILLING,
          fromBranchId: outward.branch_id,
          toBranchId: outward.branch_id,
          fromCounterId: outward.counter_id,
          toCounterId: outward.counter_id,
          voucherType: 'CASHIER_RECEIPT_CONFIRMED',
          voucherId: outward.id,
          voucherNumber: outward.voucher_number,
          performedById: actor.userId,
          notes: 'Cashier scanned and confirmed physical custody',
        });
      }
    });

    const refreshed = await this.getCounterOutwardById(actor, outward.id);
    return {
      success: true,
      message: `Cashier receipt confirmed for ${targetItems.length} piece(s) on ${outward.voucher_number}`,
      data: refreshed.data,
    };
  }

  private resolveTargetOutwardItems<T extends { id: string; piece_id: string; barcode_snapshot: string }>(
    allItems: T[],
    barcodes?: string[],
    pieceIds?: string[],
  ): T[] {
    const cleanBarcodes = (barcodes || []).map((b) => b.trim().toUpperCase()).filter(Boolean);
    const cleanIds = (pieceIds || []).map((id) => id.trim()).filter(Boolean);
    if (cleanBarcodes.length === 0 && cleanIds.length === 0) {
      return [];
    }

    const selected = new Map<string, T>();
    for (const bc of cleanBarcodes) {
      const match = allItems.find((i) => i.barcode_snapshot.toUpperCase() === bc);
      if (!match) throw new BadRequestException(`Barcode '${bc}' is not part of this Outward voucher`);
      selected.set(match.id, match);
    }
    for (const pid of cleanIds) {
      const match = allItems.find((i) => i.piece_id === pid);
      if (!match) throw new BadRequestException(`Piece '${pid}' is not part of this Outward voucher`);
      selected.set(match.id, match);
    }
    return Array.from(selected.values());
  }

  /**
   * Step 1 of partial or full cancellation: Cashier or authorized staff records return handover.
   * Pieces remain PENDING_BILLING until Sales Executive confirms physical return at counter.
   */
  async requestReturnHandover(
    actor: { userId: string; role: string },
    outwardId: string,
    dto: ReturnHandoverDto,
  ) {
    const outward = await this.prisma.sellingCounterOutwardVoucher.findUnique({
      where: { id: outwardId },
      include: { items: true },
    });
    if (!outward) throw new NotFoundException(`Counter Outward '${outwardId}' not found`);

    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);
    if (authorized && !authorized.includes(outward.branch_id)) {
      throw new ForbiddenException('Access denied to unauthorized branch counter outward');
    }

    const explicitTargets = this.resolveTargetOutwardItems(
      outward.items,
      dto.barcodes,
      dto.piece_ids,
    );
    const targets =
      explicitTargets.length > 0
        ? explicitTargets
        : outward.items.filter(
            (i) =>
              i.item_status === CounterOutwardItemStatus.WITH_CASHIER ||
              i.item_status === CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
          );

    if (targets.length === 0) {
      throw new BadRequestException('No returnable pieces found on this Counter Outward');
    }

    for (const item of targets) {
      if (
        item.item_status !== CounterOutwardItemStatus.WITH_CASHIER &&
        item.item_status !== CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT
      ) {
        throw new BadRequestException(
          `Piece ${item.barcode_snapshot} cannot be returned (current item status: ${item.item_status})`,
        );
      }
    }

    const reservedPieces =
      (await this.prisma.jewelleryPiece.findMany({
        where: {
          id: { in: targets.map((t) => t.piece_id) },
          pending_invoice_id: { not: null },
        },
        select: { barcode: true, piece_code: true },
      })) || [];
    if (reservedPieces.length > 0) {
      throw new ConflictException(
        `Piece ${reservedPieces[0].barcode || reservedPieces[0].piece_code} is reserved on an active PENDING invoice; cancel or remove it from the invoice before requesting a return`,
      );
    }

    const targetIdSet = new Set(targets.map((t) => t.id));
    const updatedOutward = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      for (const item of targets) {
        await tx.sellingCounterOutwardItem.update({
          where: { id: item.id },
          data: {
            item_status: CounterOutwardItemStatus.RETURN_REQUESTED,
            return_requested_at: now,
            return_requested_by_id: actor.userId,
            return_reason: dto.reason.trim(),
          },
        });
      }

      const simulatedItems = outward.items.map((i) =>
        targetIdSet.has(i.id)
          ? { ...i, item_status: CounterOutwardItemStatus.RETURN_REQUESTED }
          : i,
      );
      const nextStatus = deriveCounterOutwardStatus(simulatedItems);

      return tx.sellingCounterOutwardVoucher.update({
        where: { id: outward.id },
        data: {
          status: nextStatus,
          return_requested_at: now,
          return_requested_by_id: actor.userId,
          return_reason: dto.reason.trim(),
        },
        include: { items: true },
      });
    });

    return {
      success: true,
      message: `Return handover recorded for ${targets.length} piece(s) on ${updatedOutward.voucher_number}. Sales Executive receipt confirmation required at counter.`,
      data: updatedOutward,
    };
  }

  /**
   * Step 2 of partial or full cancellation: Sales Executive confirms physical return receipt at counter.
   * Only returned pieces transition from PENDING_BILLING -> COUNTER_AVAILABLE with return receipt history linked to the Outward voucher.
   */
  async confirmReturnHandover(
    actor: { userId: string; role: string },
    outwardId: string,
    dto?: ConfirmReturnHandoverDto,
  ) {
    const outward = await this.prisma.sellingCounterOutwardVoucher.findUnique({
      where: { id: outwardId },
      include: { items: true },
    });
    if (!outward) throw new NotFoundException(`Counter Outward '${outwardId}' not found`);

    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role)
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);
    if (authorized && !authorized.includes(outward.branch_id)) {
      throw new ForbiddenException('Access denied to unauthorized branch counter outward');
    }

    const explicitTargets = this.resolveTargetOutwardItems(
      outward.items,
      dto?.barcodes,
      dto?.piece_ids,
    );
    const requestedItems = outward.items.filter(
      (i) => i.item_status === CounterOutwardItemStatus.RETURN_REQUESTED,
    );
    const fallbackOpenItems = outward.items.filter(
      (i) =>
        i.item_status === CounterOutwardItemStatus.WITH_CASHIER ||
        i.item_status === CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
    );

    const targets =
      explicitTargets.length > 0
        ? explicitTargets
        : requestedItems.length > 0
          ? requestedItems
          : fallbackOpenItems;

    if (targets.length === 0) {
      throw new BadRequestException('No pieces pending counter return confirmation');
    }

    for (const item of targets) {
      if (
        item.item_status === CounterOutwardItemStatus.BILLED ||
        item.item_status === CounterOutwardItemStatus.RETURNED
      ) {
        throw new BadRequestException(
          `Piece ${item.barcode_snapshot} is already ${item.item_status}`,
        );
      }
    }

    const pieceIds = targets.map((i) => i.piece_id);
    const priorReturnedCount = outward.items.filter(
      (i) => i.item_status === CounterOutwardItemStatus.RETURNED,
    ).length;
    const returnReceiptNumber = `RET-${outward.voucher_number}-${String(priorReturnedCount + 1).padStart(2, '0')}`;
    const targetIdSet = new Set(targets.map((t) => t.id));

    await this.prisma.$transaction(async (tx) => {
      await this.lockPieces(tx, pieceIds);

      const confirmedAt = new Date();
      for (const item of targets) {
        const piece = await tx.jewelleryPiece.findUnique({ where: { id: item.piece_id } });
        if (!piece || piece.current_status !== PieceStatus.PENDING_BILLING) {
          throw new ConflictException(
            `Piece ${item.barcode_snapshot} is not in PENDING_BILLING (current: ${piece?.current_status})`,
          );
        }
        if (piece.pending_invoice_id) {
          throw new ConflictException(
            `Piece ${item.barcode_snapshot} is reserved on an active PENDING invoice and cannot be returned yet`,
          );
        }

        await tx.jewelleryPiece.update({
          where: { id: piece.id },
          data: {
            current_status: PieceStatus.COUNTER_AVAILABLE,
            current_counter_id: outward.counter_id,
            current_counter_outward_id: null,
            current_custodian_id: null,
          },
        });

        await tx.sellingCounterOutwardItem.update({
          where: { id: item.id },
          data: {
            item_status: CounterOutwardItemStatus.RETURNED,
            return_confirmed_at: confirmedAt,
            return_confirmed_by_id: actor.userId,
            return_receipt_number: returnReceiptNumber,
            return_requested_at: item.return_requested_at || confirmedAt,
            return_requested_by_id: item.return_requested_by_id || actor.userId,
          },
        });

        await this.stockLedger.recordEntry(tx, {
          pieceId: piece.id,
          fromStatus: PieceStatus.PENDING_BILLING,
          toStatus: PieceStatus.COUNTER_AVAILABLE,
          fromBranchId: outward.branch_id,
          toBranchId: outward.branch_id,
          fromCounterId: outward.counter_id,
          toCounterId: outward.counter_id,
          voucherType: 'SELLING_COUNTER_RETURN_CONFIRMED',
          voucherId: outward.id,
          voucherNumber: returnReceiptNumber,
          performedById: actor.userId,
          notes:
            item.return_reason ||
            outward.return_reason ||
            `Return confirmed against ${outward.voucher_number}`,
        });
      }

      const simulatedItems = outward.items.map((i) =>
        targetIdSet.has(i.id) ? { ...i, item_status: CounterOutwardItemStatus.RETURNED } : i,
      );
      const nextStatus = deriveCounterOutwardStatus(simulatedItems);

      await tx.sellingCounterOutwardVoucher.update({
        where: { id: outward.id },
        data: {
          status: nextStatus,
          return_confirmed_at: confirmedAt,
          return_confirmed_by_id: actor.userId,
          return_requested_at: outward.return_requested_at || confirmedAt,
          return_requested_by_id: outward.return_requested_by_id || actor.userId,
        },
      });
    });

    return {
      success: true,
      returnReceiptNumber,
      message: `Counter return confirmed (${returnReceiptNumber}) for ${outward.voucher_number}; ${pieceIds.length} piece(s) are Available at Counter`,
    };
  }
}
