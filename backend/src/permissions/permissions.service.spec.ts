import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role, SpecialPermissionType, Status } from '@prisma/client';
import { PermissionsService } from './permissions.service';
import { PrismaService } from '../prisma/prisma.service';

describe('PermissionsService', () => {
  let service: PermissionsService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      employeeTemporaryPermission: {
        findUnique: vi.fn(),
        upsert: vi.fn(),
      },
      auditLog: { create: vi.fn() },
    };

    const prismaMock = {
      user: { findUnique: vi.fn() },
      employeeTemporaryPermission: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PermissionsService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<PermissionsService>(PermissionsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('allows only SUPER_ADMIN to toggle SPECIAL_DAY_BILLING and blocks ADMIN', async () => {
    await expect(
      service.toggleSpecialPermission(
        { userId: 'adm-1', role: Role.ADMIN },
        'se-1',
        SpecialPermissionType.SPECIAL_DAY_BILLING,
        true,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects granting SPECIAL_DAY_BILLING to non-Sales Executive staff', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'cs-1',
      name: 'Cashier',
      role: Role.CASHIER,
      status: Status.ACTIVE,
    });

    await expect(
      service.toggleSpecialPermission(
        { userId: 'sadm-1', role: Role.SUPER_ADMIN },
        'cs-1',
        SpecialPermissionType.SPECIAL_DAY_BILLING,
        true,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('grants SPECIAL_DAY_BILLING with AuditLog and reflects immediate revocation on live check', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'se-1',
      name: 'Kiran Patel',
      role: Role.SALES_EXECUTIVE,
      status: Status.ACTIVE,
      employee_code: 'EMP-SE-001',
    });
    prisma.__tx.employeeTemporaryPermission.findUnique.mockResolvedValue(null);
    prisma.__tx.employeeTemporaryPermission.upsert.mockResolvedValue({
      id: 'perm-1',
      employee_id: 'se-1',
      permission_type: SpecialPermissionType.SPECIAL_DAY_BILLING,
      is_enabled: true,
      enabled_at: new Date(),
      enabled_by: { id: 'sadm-1', name: 'Super Admin', employee_code: 'EMP-SADM-001' },
      disabled_at: null,
      disabled_by: null,
      reason: 'Diwali peak rush',
      updated_at: new Date(),
    });

    const onRes = await service.toggleSpecialPermission(
      { userId: 'sadm-1', role: Role.SUPER_ADMIN },
      'se-1',
      SpecialPermissionType.SPECIAL_DAY_BILLING,
      true,
      'Diwali peak rush',
    );
    expect(onRes.success).toBe(true);
    expect(onRes.data.isEnabled).toBe(true);
    expect(prisma.__tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'SPECIAL_PERMISSION_ENABLED' }),
      }),
    );

    // Live DB check sees OFF immediately after revocation
    prisma.employeeTemporaryPermission.findUnique.mockResolvedValue({ is_enabled: false });
    await expect(
      service.assertSalesExecutivePermission(
        { userId: 'se-1', role: Role.SALES_EXECUTIVE },
        SpecialPermissionType.SPECIAL_DAY_BILLING,
        'Preparing sales invoices',
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
