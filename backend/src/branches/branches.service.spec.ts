import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { Role, Status } from '@prisma/client';
import { BranchesService } from './branches.service';
import { PrismaService } from '../prisma/prisma.service';

describe('BranchesService', () => {
  let service: BranchesService;
  let prismaMock: {
    branch: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
    employeeBranch: {
      findMany: ReturnType<typeof vi.fn>;
    };
    user: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      branch: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      employeeBranch: {
        findMany: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BranchesService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<BranchesService>(BranchesService);
  });

  it('findAll includes Product/Price/Supervisor/Purchase/Barcode counts and excludes Admin roles', async () => {
    prismaMock.branch.findMany.mockResolvedValue([
      {
        id: 'branch-dan',
        code: 'DAN',
        name: 'SARA Gandevikar Jewellers - Gold Section',
        address: 'Dandia Bazar',
        city: 'Vadodara',
        phone: null,
        status: Status.ACTIVE,
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        _count: { schemes: 2, payments: 4, products: 10 },
        employeeAssignments: [
          { employee_id: 'e1', role: Role.SALES_EXECUTIVE, employee: { id: 'e1', role: Role.SALES_EXECUTIVE, status: Status.ACTIVE } },
          { employee_id: 'e2', role: Role.CASHIER, employee: { id: 'e2', role: Role.CASHIER, status: Status.ACTIVE } },
          { employee_id: 'e3', role: Role.MANAGER, employee: { id: 'e3', role: Role.MANAGER, status: Status.ACTIVE } },
          { employee_id: 'e4', role: Role.PRODUCT_MANAGER, employee: { id: 'e4', role: Role.PRODUCT_MANAGER, status: Status.ACTIVE } },
          { employee_id: 'e5', role: Role.PRICE_MANAGER, employee: { id: 'e5', role: Role.PRICE_MANAGER, status: Status.ACTIVE } },
          { employee_id: 'e6', role: Role.ADMIN, employee: { id: 'e6', role: Role.ADMIN, status: Status.ACTIVE } },
        ],
      },
    ]);

    const result = await service.findAll();

    expect(result).toHaveLength(1);
    expect(result[0].counts).toEqual({
      schemes: 2,
      payments: 4,
      products: 10,
      salesExecutives: 1,
      cashiers: 1,
      managers: 1,
      supervisors: 0,
      purchaseOperators: 0,
      barcodeOperators: 0,
      productManagers: 1,
      priceManagers: 1,
      totalStaff: 5,
    });
  });

  it('getBranchStaffRoster returns all operational role buckets and excludes Super Admin/Admin', async () => {
    prismaMock.branch.findUnique.mockResolvedValue({ id: 'branch-dan', code: 'DAN', name: 'DAN' });
    prismaMock.employeeBranch.findMany.mockResolvedValue([
      {
        id: 'a1',
        role: Role.PRODUCT_MANAGER,
        is_primary: true,
        effective_from: new Date('2026-01-01T00:00:00.000Z'),
        employee: {
          id: 'u1',
          name: 'Neha Joshi',
          email: 'products@sara.com',
          mobile: '+919876543204',
          role: Role.PRODUCT_MANAGER,
          employee_code: 'EMP-PM-001',
          status: Status.ACTIVE,
        },
      },
      {
        id: 'a2',
        role: Role.PRICE_MANAGER,
        is_primary: true,
        effective_from: new Date('2026-01-01T00:00:00.000Z'),
        employee: {
          id: 'u2',
          name: 'Kiran Parekh',
          email: 'pricing@sara.com',
          mobile: '+919876543205',
          role: Role.PRICE_MANAGER,
          employee_code: 'EMP-PR-001',
          status: Status.ACTIVE,
        },
      },
      {
        id: 'a3',
        role: Role.SUPER_ADMIN,
        is_primary: true,
        effective_from: new Date('2026-01-01T00:00:00.000Z'),
        employee: {
          id: 'u3',
          name: 'Super Admin',
          email: 'admin@sara.com',
          mobile: '+919876543210',
          role: Role.SUPER_ADMIN,
          employee_code: 'EMP-ADM01',
          status: Status.ACTIVE,
        },
      },
    ]);

    const roster = await service.getBranchStaffRoster('branch-dan');

    expect(roster.productManagers).toHaveLength(1);
    expect(roster.priceManagers).toHaveLength(1);
    expect(roster.totalCount).toBe(2);
  });

  it('getAvailableStaff queries operational roles excluding Super Admin and Admin', async () => {
    prismaMock.user.findMany.mockResolvedValue([]);

    await service.getAvailableStaff();

    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          role: {
            in: expect.arrayContaining([
              Role.SALES_EXECUTIVE,
              Role.CASHIER,
              Role.MANAGER,
              Role.SUPERVISOR,
              Role.PURCHASE_OPERATOR,
              Role.BARCODE_OPERATOR,
              Role.PRODUCT_MANAGER,
              Role.PRICE_MANAGER,
            ]),
          },
          status: Status.ACTIVE,
        },
      }),
    );
  });

  it('assignEmployee blocks assigning Admin or Super Admin roles to a branch roster', async () => {
    prismaMock.branch.findUnique.mockResolvedValue({ id: 'branch-dan', name: 'DAN' });
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'admin-1',
      name: 'Operations Admin',
      role: Role.ADMIN,
    });

    await expect(
      service.assignEmployee('super-admin-1', {
        branch_id: 'branch-dan',
        employee_id: 'admin-1',
        role: Role.ADMIN,
        is_primary: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
