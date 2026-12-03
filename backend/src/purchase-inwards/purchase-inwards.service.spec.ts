import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PieceStatus, Role, Status, VoucherStatus } from '@prisma/client';
import { PurchaseInwardsService } from './purchase-inwards.service';
import { PrismaService } from '../prisma/prisma.service';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';

describe('PurchaseInwardsService', () => {
  let service: PurchaseInwardsService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      documentSeries: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ prefix: 'PINV', padding: 5 }),
      },
      purchaseInwardVoucher: {
        create: vi.fn(),
        update: vi.fn(),
      },
      jewelleryPiece: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
        update: vi.fn(),
      },
      stockLedgerEntry: {
        create: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const prismaMock = {
      supplier: { findUnique: vi.fn() },
      branch: { findFirst: vi.fn(), findUnique: vi.fn() },
      department: { findFirst: vi.fn() },
      purchaseInwardVoucher: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PurchaseInwardsService,
        StockLedgerService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<PurchaseInwardsService>(PurchaseInwardsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('posts 10 pieces into MAIN_PURCHASE and hides purchase cost from Barcode Operator', async () => {
    prisma.supplier.findUnique.mockResolvedValue({ id: 'sup-1', name: 'Shree Suvarna' });
    prisma.branch.findFirst.mockResolvedValue({ id: 'br-gld', code: 'GLD', is_main_hub: true, status: Status.ACTIVE });
    prisma.department.findFirst.mockResolvedValue({ id: 'dept-pur', code: 'PURCHASE' });

    const createdPieces = Array.from({ length: 10 }, (_, i) => ({
      id: `pc-${i + 1}`,
      piece_code: `PC-2026-00000${i + 1}`,
      purchase_inward_id: 'pinv-1',
      purchase_inward_line_id: 'line-1',
      item_name: '22K Gold Bangles',
      material: 'GOLD',
      purity: '22K',
      gross_weight_gm: 10,
      net_gold_weight_gm: 9.5,
      stone_weight_gm: 0.5,
      diamond_weight_ct: 0,
      purchase_cost: 68000,
      current_status: PieceStatus.MAIN_PURCHASE,
      current_branch_id: 'br-gld',
      current_department_id: 'dept-pur',
    }));

    prisma.__tx.purchaseInwardVoucher.create.mockResolvedValue({
      id: 'pinv-1',
      voucher_number: 'PINV-2026-27-00001',
      supplier_bill_number: 'SB-101',
      lines: [
        {
          id: 'line-1',
          line_no: 1,
          item_name: '22K Gold Bangles',
          material: 'GOLD',
          purity: '22K',
          pieces_count: 10,
          gross_weight_gm: 100,
          net_gold_weight_gm: 95,
          stone_weight_gm: 5,
          diamond_weight_ct: 0,
          purchase_value: 680000,
        },
      ],
    });
    let pieceIdx = 0;
    prisma.__tx.jewelleryPiece.create.mockImplementation(() => createdPieces[pieceIdx++]);

    prisma.purchaseInwardVoucher.findUnique.mockResolvedValue({
      id: 'pinv-1',
      voucher_number: 'PINV-2026-27-00001',
      status: VoucherStatus.POSTED,
      branch: { id: 'br-gld', code: 'GLD', name: 'Gold Section' },
      department: { id: 'dept-pur', code: 'PURCHASE', name: 'MAIN Purchase' },
      supplier: { id: 'sup-1', code: 'SUP-001', name: 'Shree Suvarna' },
      supplier_bill_number: 'SB-101',
      supplier_bill_date: new Date('2026-11-29'),
      total_pieces: 10,
      total_gross_weight_gm: 100,
      total_net_weight_gm: 95,
      total_stone_weight_gm: 5,
      total_purchase_value: 680000,
      lines: [
        {
          id: 'line-1',
          line_no: 1,
          item_name: '22K Gold Bangles',
          material: 'GOLD',
          purity: '22K',
          pieces_count: 10,
          gross_weight_gm: 100,
          net_gold_weight_gm: 95,
          stone_weight_gm: 5,
          diamond_weight_ct: 0,
          purchase_value: 680000,
        },
      ],
      pieces: createdPieces,
    });

    const createdRes = await service.create(
      { userId: 'po-1', role: Role.PURCHASE_OPERATOR },
      {
        supplier_id: 'sup-1',
        supplier_bill_number: 'SB-101',
        supplier_bill_date: '2026-11-29',
        post_now: true,
        lines: [
          {
            item_name: '22K Gold Bangles',
            pieces_count: 10,
            gross_weight_gm: 100,
            net_gold_weight_gm: 95,
            stone_weight_gm: 5,
            purchase_value: 680000,
          },
        ],
      },
    );

    expect(createdRes.success).toBe(true);
    expect(prisma.__tx.jewelleryPiece.create).toHaveBeenCalledTimes(10);
    expect(prisma.__tx.stockLedgerEntry.create).toHaveBeenCalledTimes(10);
    expect((createdRes.data as any).totalPurchaseValue).toBe(680000);

    // Barcode Operator viewing the same voucher must NOT see purchase costs
    const barcodeView = await service.findOne({ userId: 'bo-1', role: Role.BARCODE_OPERATOR }, 'pinv-1');
    expect((barcodeView.data as any).totalPurchaseValue).toBeUndefined();
    expect((barcodeView.data.pieces[0] as any).purchaseCost).toBeUndefined();
  });

  it('blocks reversal of Purchase Inward when pieces have moved out of MAIN_PURCHASE', async () => {
    prisma.purchaseInwardVoucher.findUnique.mockResolvedValue({
      id: 'pinv-1',
      voucher_number: 'PINV-2026-27-00001',
      status: VoucherStatus.POSTED,
      pieces: [
        { id: 'pc-1', piece_code: 'PC-1', current_status: PieceStatus.MAIN_BARCODE },
      ],
    });

    await expect(
      service.reverseVoucher(
        { userId: 'sup-1', role: Role.SUPERVISOR },
        'pinv-1',
        { correction_reason: 'Duplicate bill' },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
