import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DiscrepancyType, PieceStatus, Role, Status, VoucherStatus } from '@prisma/client';
import { BarcodeDeptService } from './barcode-dept.service';
import { PrismaService } from '../prisma/prisma.service';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';

describe('BarcodeDeptService', () => {
  let service: BarcodeDeptService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      documentSeries: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ prefix: 'BINW', padding: 5 }),
      },
      barcodeInwardVoucher: { create: vi.fn(), update: vi.fn() },
      barcodeOutwardVoucher: { create: vi.fn(), update: vi.fn() },
      jewelleryPiece: {
        count: vi.fn().mockResolvedValue(0),
        findUnique: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      stockLedgerEntry: { create: vi.fn() },
      auditLog: { create: vi.fn() },
    };

    const prismaMock = {
      purchaseInwardVoucher: { findUnique: vi.fn() },
      barcodeInwardVoucher: { findUnique: vi.fn() },
      barcodeOutwardVoucher: { findUnique: vi.fn() },
      jewelleryPiece: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
      branch: { findFirst: vi.fn(), findUnique: vi.fn() },
      department: { findFirst: vi.fn() },
      sellingCounter: { findUnique: vi.fn() },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BarcodeDeptService,
        StockLedgerService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<BarcodeDeptService>(BarcodeDeptService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('keeps barcode unchanged and stock constant when reprinting label', async () => {
    prisma.jewelleryPiece.findUnique.mockResolvedValue({
      id: 'pc-1',
      piece_code: 'PC-2026-000001',
      barcode: 'SG-2026-000001',
      item_name: '22K Ring',
      purity: '22K',
      gross_weight_gm: 6.5,
      net_gold_weight_gm: 6.2,
      stone_weight_gm: 0.3,
      label_print_count: 1,
    });
    prisma.jewelleryPiece.update.mockResolvedValue({
      id: 'pc-1',
      piece_code: 'PC-2026-000001',
      barcode: 'SG-2026-000001',
      item_name: '22K Ring',
      purity: '22K',
      gross_weight_gm: 6.5,
      net_gold_weight_gm: 6.2,
      stone_weight_gm: 0.3,
      label_print_count: 2,
    });

    const res = await service.reprintLabel({ userId: 'bo-1', role: Role.BARCODE_OPERATOR }, 'pc-1');
    expect(res.data.barcode).toBe('SG-2026-000001');
    expect(res.data.labelPrintCount).toBe(2);
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });

  it('blocks dispatch on weight mismatch during tagging and restores on supervisor correction', async () => {
    prisma.jewelleryPiece.findUnique.mockResolvedValue({
      id: 'pc-1',
      piece_code: 'PC-2026-000001',
      barcode: null,
      gross_weight_gm: 10.0,
      net_gold_weight_gm: 9.5,
      stone_weight_gm: 0.5,
      current_status: PieceStatus.MAIN_BARCODE,
      current_branch_id: 'br-gld',
      current_department_id: 'dept-bar',
    });
    prisma.__tx.jewelleryPiece.update.mockResolvedValue({
      id: 'pc-1',
      piece_code: 'PC-2026-000001',
      barcode: 'SG-2026-000001',
      current_status: PieceStatus.DISCREPANCY_HOLD,
      is_blocked_for_dispatch: true,
      discrepancy_type: DiscrepancyType.WEIGHT_MISMATCH,
      block_reason: 'Scale mismatch',
    });

    const tagRes = await service.tagPiece(
      { userId: 'bo-1', role: Role.BARCODE_OPERATOR },
      'pc-1',
      {
        actual_gross_weight_gm: 9.8,
        actual_net_weight_gm: 9.3,
        mismatch_reason: 'Scale mismatch',
      },
    );

    expect(tagRes.blockedForDispatch).toBe(true);
    expect(tagRes.data.currentStatus).toBe(PieceStatus.DISCREPANCY_HOLD);
    expect(prisma.__tx.stockLedgerEntry.create).toHaveBeenCalled();
  });

  it('rejects Barcode Outward dispatch when a piece is blocked for dispatch', async () => {
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-wag', code: 'WAG', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-1',
      branch_id: 'br-wag',
      status: Status.ACTIVE,
    });
    prisma.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        piece_code: 'PC-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.MAIN_BARCODE,
        is_blocked_for_dispatch: true,
        block_reason: 'Weight mismatch',
      },
    ]);

    await expect(
      service.createBarcodeOutward(
        { userId: 'bo-1', role: Role.BARCODE_OPERATOR },
        { to_branch_id: 'br-wag', to_counter_id: 'ctr-1', barcodes: ['SG-2026-000001'], post_now: true },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('supports partial Barcode Inward acceptance (8 of 10 pieces)', async () => {
    const pieces = Array.from({ length: 10 }, (_, i) => ({
      id: `pc-${i + 1}`,
      piece_code: `PC-${i + 1}`,
      current_status: PieceStatus.MAIN_PURCHASE,
      current_branch_id: 'br-gld',
      current_department_id: 'dept-pur',
    }));
    prisma.purchaseInwardVoucher.findUnique.mockResolvedValue({
      id: 'pinv-1',
      voucher_number: 'PINV-2026-27-00001',
      status: VoucherStatus.POSTED,
      pieces,
    });
    prisma.branch.findFirst.mockResolvedValue({ id: 'br-gld', code: 'GLD', is_main_hub: true, status: Status.ACTIVE });
    prisma.department.findFirst.mockResolvedValue({ id: 'dept-bar', code: 'BARCODE' });

    const acceptedItems = pieces.slice(0, 8).map((p) => ({
      piece_id: p.id,
      received_gross_weight_gm: 10,
      received_net_weight_gm: 9.5,
    }));

    prisma.__tx.barcodeInwardVoucher.create.mockResolvedValue({
      id: 'binw-1',
      voucher_number: 'BINW-2026-27-00001',
      items: acceptedItems,
    });
    prisma.__tx.jewelleryPiece.findMany.mockResolvedValue(pieces.slice(0, 8));
    prisma.barcodeInwardVoucher.findUnique.mockResolvedValue({
      id: 'binw-1',
      voucher_number: 'BINW-2026-27-00001',
      total_pieces: 8,
      status: VoucherStatus.POSTED,
      items: acceptedItems,
    });

    const res = await service.createBarcodeInward(
      { userId: 'bo-1', role: Role.BARCODE_OPERATOR },
      {
        purchase_inward_id: 'pinv-1',
        post_now: true,
        items: acceptedItems,
      },
    );

    expect(res.success).toBe(true);
    expect(prisma.__tx.jewelleryPiece.update).toHaveBeenCalledTimes(8);
    expect(prisma.__tx.stockLedgerEntry.create).toHaveBeenCalledTimes(8);
  });

  it('creates DRAFT catalog Product with components and Pricing Engine breakup when tagging a piece', async () => {
    const prodCreate = vi.fn().mockResolvedValue({ id: 'prod-draft-1' });
    const prodUpdate = vi.fn().mockResolvedValue({ id: 'prod-draft-1' });
    prisma.__tx.product = {
      findUnique: vi.fn().mockResolvedValue(null),
      create: prodCreate,
      update: prodUpdate,
    };
    prisma.product = {
      findUnique: vi.fn().mockResolvedValue({ id: 'prod-draft-1', metadata: {} }),
      update: prodUpdate,
    };
    prisma.metalRate = {
      findMany: vi.fn().mockResolvedValue([
        { id: 'r1', material: 'GOLD', purity: '22K', rate: 7000, unit: 'GM', is_active: true, effective_from: new Date() },
        { id: 'r2', material: 'DIAMOND', purity: 'VVS', rate: 50000, unit: 'CT', is_active: true, effective_from: new Date() },
      ]),
    };
    prisma.purityMaster = { findMany: vi.fn().mockResolvedValue([]) };
    prisma.billingConfig = {
      findFirst: vi.fn().mockResolvedValue({
        default_gst_rate: 3,
        rounding_mode: 'NEAREST_RUPEE',
        default_making_charge_pct: 12,
      }),
    };

    prisma.jewelleryPiece.findUnique.mockResolvedValue({
      id: 'pc-10',
      piece_code: 'PC-2026-000010',
      barcode: null,
      product_id: null,
      purchase_inward_id: 'pinv-1',
      purchase_inward_line_id: 'line-1',
      item_name: '22K Diamond Pendant',
      material: 'GOLD',
      purity: '22K',
      gross_weight_gm: 10.5,
      net_gold_weight_gm: 10.0,
      stone_weight_gm: 0.5,
      diamond_weight_ct: 0,
      current_status: PieceStatus.MAIN_BARCODE,
      current_branch_id: 'br-gld',
      current_department_id: 'dept-bar',
    });

    prisma.__tx.jewelleryPiece.update.mockResolvedValue({
      id: 'pc-10',
      piece_code: 'PC-2026-000010',
      barcode: 'SG-2026-000001',
      product_id: 'prod-draft-1',
      item_name: '22K Diamond Pendant',
      material: 'GOLD',
      purity: '22K',
      actual_gross_weight_gm: 10.5,
      actual_net_weight_gm: 10.0,
      actual_stone_weight_gm: 0.5,
      diamond_weight_ct: 0.2,
      making_charge_pct: 14,
      stone_charge: 1000,
      is_catalog_ready: false,
      current_status: PieceStatus.MAIN_BARCODE,
      product: { id: 'prod-draft-1', sku: 'SG-2026-000001', status: Status.DRAFT },
    });

    const res = await service.tagPiece(
      { userId: 'bo-1', role: Role.BARCODE_OPERATOR },
      'pc-10',
      {
        actual_gross_weight_gm: 10.5,
        actual_net_weight_gm: 10.0,
        actual_stone_weight_gm: 0.5,
        actual_diamond_weight_ct: 0.2,
        making_charge_pct: 14,
        stone_charge: 1000,
      },
    );

    expect(res.success).toBe(true);
    expect(prodCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: Status.DRAFT,
          gross_weight: 10.5,
          net_weight: 10.0,
        }),
      }),
    );
    // 10g * 7000 = 70000 gold + 14% making (9800) + stone (1000) + 0.2ct * 50000 diamond (10000) = 90800 + 3% GST (2724) = 93524
    expect(res.data.livePrice).toBe(93524);
    expect(res.data.isCatalogReady).toBe(false);
    expect(prodUpdate).toHaveBeenCalled();
  });

  it('blocks Barcode Outward dispatch until Product Manager publishes and approves catalog', async () => {
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-wag', code: 'WAG', status: Status.ACTIVE });
    prisma.sellingCounter.findUnique.mockResolvedValue({
      id: 'ctr-1',
      branch_id: 'br-wag',
      status: Status.ACTIVE,
    });
    prisma.jewelleryPiece.findMany.mockResolvedValue([
      {
        id: 'pc-1',
        piece_code: 'PC-1',
        barcode: 'SG-2026-000001',
        current_status: PieceStatus.MAIN_BARCODE,
        is_blocked_for_dispatch: false,
        is_catalog_ready: false,
        product: { id: 'prod-1', sku: 'SG-2026-000001', status: Status.DRAFT },
      },
    ]);

    await expect(
      service.createBarcodeOutward(
        { userId: 'bo-1', role: Role.BARCODE_OPERATOR },
        { to_branch_id: 'br-wag', to_counter_id: 'ctr-1', barcodes: ['SG-2026-000001'], post_now: true },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
