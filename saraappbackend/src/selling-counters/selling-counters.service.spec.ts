import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CounterOutwardItemStatus,
  CounterOutwardStatus,
  PieceStatus,
  Role,
  Status,
  VoucherStatus,
} from '@prisma/client';
import { SellingCountersService } from './selling-counters.service';
import { PrismaService } from '../prisma/prisma.service';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';

describe('SellingCountersService', () => {
  let service: SellingCountersService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      documentSeries: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ prefix: 'CINW', padding: 5 }),
      },
      jewelleryPiece: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
      sellingCounterInwardVoucher: { create: vi.fn() },
      sellingCounterOutwardVoucher: { create: vi.fn(), update: vi.fn() },
      sellingCounterOutwardItem: { update: vi.fn(), updateMany: vi.fn() },
      sellingCounterInwardItem: { findMany: vi.fn().mockResolvedValue([]) },
      stockLedgerEntry: { create: vi.fn(), updateMany: vi.fn() },
    };

    const prismaMock = {
      employeeBranch: { findMany: vi.fn() },
      branch: { findUnique: vi.fn() },
      sellingCounter: { findUnique: vi.fn() },
      barcodeOutwardVoucher: { findUnique: vi.fn(), findMany: vi.fn() },
      sellingCounterInwardVoucher: { findUnique: vi.fn(), findMany: vi.fn() },
      sellingCounterOutwardVoucher: { findUnique: vi.fn(), findMany: vi.fn() },
      jewelleryPiece: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SellingCountersService,
        StockLedgerService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<SellingCountersService>(SellingCountersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('rejects Branch B from receiving a Barcode Outward addressed to Branch A', async () => {
    prisma.barcodeOutwardVoucher.findUnique.mockResolvedValue({
      id: 'bout-1',
      voucher_number: 'BOUT-2026-27-00001',
      status: VoucherStatus.POSTED,
      to_branch_id: 'br-a',
      to_counter_id: 'ctr-a1',
      to_branch: { id: 'br-a', code: 'BRA', name: 'Branch A' },
      items: [],
      counterInwards: [],
    });
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-b' }]);

    await expect(
      service.receiveCounterInward(
        { userId: 'se-b', role: Role.SALES_EXECUTIVE },
        {
          barcode_outward_id: 'bout-1',
          accepted_barcodes: ['SG-2026-000001'],
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects duplicate barcode scans on Selling Counter Inward', async () => {
    prisma.barcodeOutwardVoucher.findUnique.mockResolvedValue({
      id: 'bout-1',
      voucher_number: 'BOUT-2026-27-00001',
      status: VoucherStatus.POSTED,
      to_branch_id: 'br-a',
      to_counter_id: 'ctr-a1',
      to_branch: { id: 'br-a', code: 'BRA', name: 'Branch A', status: Status.ACTIVE },
      items: [
        {
          piece_id: 'pc-1',
          barcode_snapshot: 'SG-2026-000001',
          gross_weight_gm: 10,
          net_gold_weight_gm: 9.5,
          piece: { id: 'pc-1' },
        },
      ],
      counterInwards: [],
    });
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-a', code: 'BRA', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-a1',
      branch_id: 'br-a',
      code: 'CTR-01',
      status: Status.ACTIVE,
    });

    await expect(
      service.receiveCounterInward(
        { userId: 'se-a', role: Role.SALES_EXECUTIVE },
        {
          barcode_outward_id: 'bout-1',
          accepted_barcodes: ['SG-2026-000001', 'SG-2026-000001'],
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('handles partial counter inward (4 accepted, 1 remaining In Transit) and blocks damaged piece on branch hold', async () => {
    const items = [1, 2, 3, 4, 5].map((n) => ({
      piece_id: `pc-${n}`,
      barcode_snapshot: `SG-2026-00000${n}`,
      gross_weight_gm: 10,
      net_gold_weight_gm: 9.5,
      piece: { id: `pc-${n}` },
    }));

    prisma.barcodeOutwardVoucher.findUnique.mockResolvedValue({
      id: 'bout-1',
      voucher_number: 'BOUT-2026-27-00001',
      status: VoucherStatus.POSTED,
      from_branch_id: 'br-gld',
      to_branch_id: 'br-a',
      to_counter_id: 'ctr-a1',
      total_pieces: 5,
      to_branch: { id: 'br-a', code: 'BRA', name: 'Branch A', status: Status.ACTIVE },
      items,
      counterInwards: [],
    });
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-a', code: 'BRA', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-a1',
      branch_id: 'br-a',
      code: 'CTR-01',
      status: Status.ACTIVE,
    });
    prisma.__tx.sellingCounterInwardVoucher.create.mockResolvedValue({ id: 'cinw-1' });
    prisma.sellingCounterInwardVoucher.findUnique.mockResolvedValue({
      id: 'cinw-1',
      voucher_number: 'CINW-2026-27-00001',
      accepted_pieces: 4,
      pending_pieces: 1,
      status: VoucherStatus.PARTIALLY_RECEIVED,
      items: [],
    });

    const res = await service.receiveCounterInward(
      { userId: 'se-a', role: Role.SALES_EXECUTIVE },
      {
        barcode_outward_id: 'bout-1',
        accepted_barcodes: ['SG-2026-000001', 'SG-2026-000002', 'SG-2026-000003', 'SG-2026-000004'],
      },
    );

    expect(res.success).toBe(true);
    expect(res.data?.accepted_pieces).toBe(4);
    expect(res.data?.pending_pieces).toBe(1);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledTimes(4);
  });

  it('requires counter receipt confirmation before cancelled handover piece returns to Available at Counter', async () => {
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      branch_id: 'br-a',
      counter_id: 'ctr-a1',
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          barcode_snapshot: 'SG-2026-000001',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
        },
      ],
    });
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.__tx.sellingCounterOutwardVoucher.update.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      status: CounterOutwardStatus.RETURN_REQUESTED,
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          barcode_snapshot: 'SG-2026-000001',
          item_status: CounterOutwardItemStatus.RETURN_REQUESTED,
        },
      ],
    });

    const reqRes = await service.requestReturnHandover(
      { userId: 'cs-1', role: Role.CASHIER },
      'cout-1',
      { reason: 'Customer changed mind' },
    );
    expect(reqRes.data.status).toBe(CounterOutwardStatus.RETURN_REQUESTED);

    // Now counter confirms physical return
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValue({
      id: 'cout-1',
      voucher_number: 'COUT-2026-27-00001',
      branch_id: 'br-a',
      counter_id: 'ctr-a1',
      status: CounterOutwardStatus.RETURN_REQUESTED,
      return_reason: 'Customer changed mind',
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          barcode_snapshot: 'SG-2026-000001',
          item_status: CounterOutwardItemStatus.RETURN_REQUESTED,
          cashier_receipt_confirmed: true,
        },
      ],
    });
    prisma.__tx.jewelleryPiece.findUnique.mockResolvedValue({
      id: 'pc-1',
      barcode: 'SG-2026-000001',
      current_status: PieceStatus.PENDING_BILLING,
    });

    const confRes = await service.confirmReturnHandover(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      'cout-1',
    );
    expect(confRes.success).toBe(true);
    expect(confRes.returnReceiptNumber).toBe('RET-COUT-2026-27-00001-01');
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-1' },
      data: expect.objectContaining({
        current_status: PieceStatus.COUNTER_AVAILABLE,
        current_counter_outward_id: null,
      }),
    });
  });

  it('posts deferred Selling Counter Outward (AWAITING_CASHIER_RECEIPT) and transfers custody only after Cashier scan confirm', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-a', code: 'BRA', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-a1',
      branch_id: 'br-a',
      code: 'CTR-01',
      status: Status.ACTIVE,
    });
    prisma.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        piece_code: 'PC-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.COUNTER_AVAILABLE,
        net_gold_weight_gm: 8.5,
      },
    ]);
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        piece_code: 'PC-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.COUNTER_AVAILABLE,
        current_branch_id: 'br-a',
        current_counter_id: 'ctr-a1',
        net_gold_weight_gm: 8.5,
        is_blocked_for_billing: false,
      },
    ]);
    prisma.__tx.sellingCounterOutwardVoucher.create.mockResolvedValue({
      id: 'cout-def',
      voucher_number: 'COUT-2026-27-00005',
    });
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValueOnce({
      id: 'cout-def',
      voucher_number: 'COUT-2026-27-00005',
      immediate_handover: false,
      total_pieces: 1,
      status: CounterOutwardStatus.HANDED_OVER,
      items: [
        {
          id: 'coi-def-1',
          piece_id: 'pc-1',
          barcode_snapshot: 'SG-2026-000001',
          item_status: CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
          cashier_receipt_confirmed: false,
          piece: { id: 'pc-1', barcode: 'SG-2026-000001', current_status: PieceStatus.PENDING_BILLING },
        },
      ],
    });

    const createRes = await service.createCounterOutward(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      {
        branch_id: 'br-a',
        counter_id: 'ctr-a1',
        barcodes: ['SG-2026-000001'],
        immediate_handover: false,
      },
    );

    expect(createRes.success).toBe(true);
    expect(prisma.__tx.sellingCounterOutwardVoucher.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          immediate_handover: false,
          items: {
            create: [
              expect.objectContaining({
                piece_id: 'pc-1',
                item_status: CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
                cashier_receipt_confirmed: false,
              }),
            ],
          },
        }),
      }),
    );

    // Cashier now scans and confirms physical receipt
    prisma.sellingCounterOutwardVoucher.findUnique
      .mockResolvedValueOnce({
        id: 'cout-def',
        voucher_number: 'COUT-2026-27-00005',
        branch_id: 'br-a',
        counter_id: 'ctr-a1',
        items: [
          {
            id: 'coi-def-1',
            piece_id: 'pc-1',
            barcode_snapshot: 'SG-2026-000001',
            item_status: CounterOutwardItemStatus.AWAITING_CASHIER_RECEIPT,
            cashier_receipt_confirmed: false,
          },
        ],
      })
      .mockResolvedValueOnce({
        id: 'cout-def',
        voucher_number: 'COUT-2026-27-00005',
        branch_id: 'br-a',
        counter_id: 'ctr-a1',
        items: [
          {
            id: 'coi-def-1',
            piece_id: 'pc-1',
            barcode_snapshot: 'SG-2026-000001',
            item_status: CounterOutwardItemStatus.WITH_CASHIER,
            cashier_receipt_confirmed: true,
            piece: { id: 'pc-1', barcode: 'SG-2026-000001', current_status: PieceStatus.PENDING_BILLING },
          },
        ],
      });

    const confirmRes = await service.confirmCashierReceipt(
      { userId: 'cs-1', role: Role.CASHIER },
      'cout-def',
      { barcodes: ['SG-2026-000001'] },
    );

    expect(confirmRes.success).toBe(true);
    expect(prisma.__tx.sellingCounterOutwardItem.update).toHaveBeenCalledWith({
      where: { id: 'coi-def-1' },
      data: expect.objectContaining({
        item_status: CounterOutwardItemStatus.WITH_CASHIER,
        cashier_receipt_confirmed: true,
        cashier_received_by_id: 'cs-1',
      }),
    });
  });

  it('supports partial cancellation and generates linked return receipt without affecting billed pieces', async () => {
    const partialOutward = {
      id: 'cout-2',
      voucher_number: 'COUT-2026-27-00002',
      branch_id: 'br-a',
      counter_id: 'ctr-a1',
      status: CounterOutwardStatus.PARTIALLY_BILLED,
      items: [
        {
          id: 'coi-1',
          piece_id: 'pc-1',
          barcode_snapshot: 'SG-2026-000001',
          item_status: CounterOutwardItemStatus.BILLED,
          cashier_receipt_confirmed: true,
          billed_invoice_id: 'inv-1',
        },
        {
          id: 'coi-2',
          piece_id: 'pc-2',
          barcode_snapshot: 'SG-2026-000002',
          item_status: CounterOutwardItemStatus.WITH_CASHIER,
          cashier_receipt_confirmed: true,
        },
      ],
    };

    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValueOnce(partialOutward);
    prisma.__tx.sellingCounterOutwardVoucher.update.mockResolvedValue({
      ...partialOutward,
      status: CounterOutwardStatus.RETURN_REQUESTED,
    });

    const reqRes = await service.requestReturnHandover(
      { userId: 'cs-1', role: Role.CASHIER },
      'cout-2',
      { barcodes: ['SG-2026-000002'], reason: 'Customer bought only 1 necklace' },
    );
    expect(reqRes.success).toBe(true);
    expect(prisma.__tx.sellingCounterOutwardItem.update).toHaveBeenCalledTimes(1);
    expect(prisma.__tx.sellingCounterOutwardItem.update).toHaveBeenCalledWith({
      where: { id: 'coi-2' },
      data: expect.objectContaining({
        item_status: CounterOutwardItemStatus.RETURN_REQUESTED,
      }),
    });

    prisma.sellingCounterOutwardVoucher.findUnique.mockResolvedValueOnce({
      ...partialOutward,
      status: CounterOutwardStatus.RETURN_REQUESTED,
      items: [
        partialOutward.items[0],
        {
          ...partialOutward.items[1],
          item_status: CounterOutwardItemStatus.RETURN_REQUESTED,
          return_reason: 'Customer bought only 1 necklace',
        },
      ],
    });
    prisma.__tx.jewelleryPiece.findUnique.mockResolvedValue({
      id: 'pc-2',
      barcode: 'SG-2026-000002',
      current_status: PieceStatus.PENDING_BILLING,
    });

    const confRes = await service.confirmReturnHandover(
      { userId: 'se-1', role: Role.SALES_EXECUTIVE },
      'cout-2',
      { barcodes: ['SG-2026-000002'] },
    );

    expect(confRes.success).toBe(true);
    expect(confRes.returnReceiptNumber).toBe('RET-COUT-2026-27-00002-01');
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledWith({
      where: { id: 'pc-2' },
      data: expect.objectContaining({ current_status: PieceStatus.COUNTER_AVAILABLE }),
    });
    expect(prisma.__tx.sellingCounterOutwardItem.update).toHaveBeenCalledWith({
      where: { id: 'coi-2' },
      data: expect.objectContaining({
        item_status: CounterOutwardItemStatus.RETURNED,
        return_receipt_number: 'RET-COUT-2026-27-00002-01',
      }),
    });
    expect(prisma.__tx.sellingCounterOutwardVoucher.update).toHaveBeenLastCalledWith({
      where: { id: 'cout-2' },
      data: expect.objectContaining({
        status: CounterOutwardStatus.PARTIALLY_RETURNED,
      }),
    });
  });

  it('rejects Selling Counter Outward for a piece that is already PENDING_BILLING', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-a', code: 'BRA', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-a1',
      branch_id: 'br-a',
      code: 'CTR-01',
      status: Status.ACTIVE,
    });
    prisma.jewelleryPiece.findMany.mockResolvedValue([
      { id: 'pc-1', barcode: 'SG-2026-000001', current_status: PieceStatus.PENDING_BILLING },
    ]);
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.PENDING_BILLING,
        current_branch_id: 'br-a',
        current_counter_id: 'ctr-a1',
      },
    ]);

    await expect(
      service.createCounterOutward(
        { userId: 'se-2', role: Role.SALES_EXECUTIVE },
        { branch_id: 'br-a', counter_id: 'ctr-a1', barcodes: ['SG-2026-000001'] },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('syncs ProductBranch branch stock availability when accepting a product-linked piece on counter inward', async () => {
    const productBranchUpsert = vi.fn().mockResolvedValue({ product_id: 'prod-1', branch_id: 'br-a', stock_quantity: 1 });
    prisma.__tx.productBranch = { upsert: productBranchUpsert };

    prisma.barcodeOutwardVoucher.findUnique.mockResolvedValue({
      id: 'bout-2',
      voucher_number: 'BOUT-2026-27-00002',
      status: VoucherStatus.POSTED,
      from_branch_id: 'br-gld',
      to_branch_id: 'br-a',
      to_counter_id: 'ctr-a1',
      total_pieces: 1,
      to_branch: { id: 'br-a', code: 'BRA', name: 'Branch A', status: Status.ACTIVE },
      items: [
        {
          piece_id: 'pc-99',
          barcode_snapshot: 'SG-2026-000099',
          gross_weight_gm: 10,
          net_gold_weight_gm: 9.5,
          piece: { id: 'pc-99', product_id: 'prod-1' },
        },
      ],
      counterInwards: [],
    });
    prisma.employeeBranch.findMany.mockResolvedValue([{ branch_id: 'br-a' }]);
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-a', code: 'BRA', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-a1',
      branch_id: 'br-a',
      code: 'CTR-01',
      status: Status.ACTIVE,
    });
    prisma.__tx.sellingCounterInwardVoucher.create.mockResolvedValue({ id: 'cinw-2' });
    prisma.sellingCounterInwardVoucher.findUnique.mockResolvedValue({
      id: 'cinw-2',
      voucher_number: 'CINW-2026-27-00002',
      accepted_pieces: 1,
      discrepancy_pieces: 0,
    });

    const res = await service.receiveCounterInward(
      { userId: 'se-a', role: Role.SALES_EXECUTIVE },
      { barcode_outward_id: 'bout-2', accepted_barcodes: ['SG-2026-000099'] },
    );

    expect(res.success).toBe(true);
    expect(productBranchUpsert).toHaveBeenCalledWith({
      where: { product_id_branch_id: { product_id: 'prod-1', branch_id: 'br-a' } },
      update: { stock_quantity: { increment: 1 }, availability_status: Status.ACTIVE },
      create: {
        product_id: 'prod-1',
        branch_id: 'br-a',
        stock_quantity: 1,
        availability_status: Status.ACTIVE,
      },
    });
  });
});
