import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AssignmentStatus, RegistrationSource, Role, Status } from '@prisma/client';

describe('UsersService', () => {
  let service: UsersService;
  let prisma: any;

  beforeEach(async () => {
    const txMock = {
      user: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      employeeBranch: {
        createMany: vi.fn(),
        updateMany: vi.fn(),
      },
      employeeTemporaryPermission: {
        updateMany: vi.fn(),
      },
      customer: {
        create: vi.fn(),
      },
      auditLog: {
        create: vi.fn(),
      },
    };

    const prismaMock = {
      user: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      branch: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
      },
      customer: {
        findFirst: vi.fn(),
      },
      auditLog: {
        findMany: vi.fn(),
      },
      $transaction: vi.fn(async (cb: any) => cb(txMock)),
      __tx: txMock,
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('prevents ADMIN from creating an ADMIN or SUPER_ADMIN account', async () => {
    await expect(
      service.createPersonByAdmin(
        { userId: 'adm-1', role: Role.ADMIN },
        {
          name: 'Another Admin',
          email: 'another@sara.com',
          mobile: '9898012345',
          password: 'password123',
          role: Role.ADMIN,
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows SUPER_ADMIN to create an ADMIN account', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.__tx.user.create.mockResolvedValue({
      id: 'u-adm-2',
      name: 'Ops Admin',
      email: 'ops@sara.com',
      mobile: '+919898012345',
      role: Role.ADMIN,
      employee_code: 'EMP-ADM-001',
      status: Status.ACTIVE,
    });
    prisma.__tx.user.findUnique.mockResolvedValue({
      id: 'u-adm-2',
      name: 'Ops Admin',
      email: 'ops@sara.com',
      mobile: '+919898012345',
      role: Role.ADMIN,
      employee_code: 'EMP-ADM-001',
      status: Status.ACTIVE,
      branchAssignments: [],
    });

    const res = await service.createPersonByAdmin(
      { userId: 'super-1', role: Role.SUPER_ADMIN },
      {
        name: 'Ops Admin',
        email: 'ops@sara.com',
        mobile: '9898012345',
        password: 'password123',
        role: Role.ADMIN,
      },
    );

    expect(res.success).toBe(true);
    expect(res.personType).toBe('STAFF');
    expect((res.data as any).role).toBe(Role.ADMIN);
    expect(prisma.__tx.auditLog.create).toHaveBeenCalled();
  });

  it('requires branch selection when creating SALES_EXECUTIVE', async () => {
    await expect(
      service.createPersonByAdmin(
        { userId: 'adm-1', role: Role.ADMIN },
        {
          name: 'Sales Exec',
          email: 'sales2@sara.com',
          mobile: '9898011111',
          password: 'password123',
          role: Role.SALES_EXECUTIVE,
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates SALES_EXECUTIVE with EmployeeBranch inside transaction', async () => {
    prisma.branch.findMany.mockResolvedValue([{ id: 'br-1' }]);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.__tx.user.create.mockResolvedValue({
      id: 'u-se-1',
      name: 'Kiran Patel',
      email: 'kiran@sara.com',
      mobile: '+919898011111',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE-001',
      status: Status.ACTIVE,
    });
    prisma.__tx.user.findUnique.mockResolvedValue({
      id: 'u-se-1',
      name: 'Kiran Patel',
      email: 'kiran@sara.com',
      mobile: '+919898011111',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE-001',
      status: Status.ACTIVE,
      branchAssignments: [
        {
          id: 'eb-1',
          branch_id: 'br-1',
          role: Role.SALES_EXECUTIVE,
          is_primary: true,
          status: 'ACTIVE',
          branch: { id: 'br-1', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
        },
      ],
    });

    const res = await service.createPersonByAdmin(
      { userId: 'adm-1', role: Role.ADMIN },
      {
        name: 'Kiran Patel',
        email: 'kiran@sara.com',
        mobile: '9898011111',
        password: 'password123',
        role: Role.SALES_EXECUTIVE,
        branch_id: 'br-1',
      },
    );

    expect(res.success).toBe(true);
    expect(prisma.__tx.employeeBranch.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          branch_id: 'br-1',
          role: Role.SALES_EXECUTIVE,
          is_primary: true,
        }),
      ],
    });
  });

  it('routes CUSTOMER role creation to Customer table with ADMIN_PANEL source', async () => {
    prisma.branch.findUnique.mockResolvedValue({ id: 'br-1', status: Status.ACTIVE });
    prisma.customer.findFirst.mockResolvedValue(null);
    prisma.__tx.customer.create.mockResolvedValue({
      id: 'cust-1',
      phone: '+919898022222',
      full_name: 'Meera Shah',
      email: null,
      registration_source: RegistrationSource.ADMIN_PANEL,
      is_phone_verified: false,
      status: Status.ACTIVE,
      preferred_branch: { id: 'br-1', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara' },
    });

    const res = await service.createPersonByAdmin(
      { userId: 'adm-1', role: Role.ADMIN },
      {
        name: 'Meera Shah',
        mobile: '9898022222',
        role: Role.CUSTOMER,
        branch_id: 'br-1',
      },
    );

    expect(res.personType).toBe('CUSTOMER');
    expect(res.alreadyExists).toBe(false);
    expect((res.data as any).phone).toBe('+919898022222');
  });

  it('blocks ADMIN from modifying an existing SUPER_ADMIN or ADMIN user', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'adm-target',
      role: Role.ADMIN,
      status: Status.ACTIVE,
      branchAssignments: [],
    });

    await expect(
      service.updateStaffStatus(
        { userId: 'adm-actor', role: Role.ADMIN },
        'adm-target',
        { status: Status.INACTIVE },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates SALES_EXECUTIVE without requiring email (mobile-only staff account)', async () => {
    prisma.branch.findMany.mockResolvedValue([{ id: 'br-1' }]);
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.__tx.user.create.mockResolvedValue({
      id: 'u-se-noemail',
      name: 'Meera Patel',
      email: null,
      mobile: '+919898033333',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE-002',
      status: Status.ACTIVE,
    });
    prisma.__tx.user.findUnique.mockResolvedValue({
      id: 'u-se-noemail',
      name: 'Meera Patel',
      email: null,
      mobile: '+919898033333',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE-002',
      status: Status.ACTIVE,
      branchAssignments: [
        {
          id: 'eb-2',
          branch_id: 'br-1',
          is_primary: true,
          assigned_at: new Date(),
          branch: { id: 'br-1', code: 'WAG', name: 'Waghodia Road', city: 'Vadodara', status: Status.ACTIVE },
        },
      ],
    });

    const res = await service.createPersonByAdmin(
      { userId: 'adm-1', role: Role.ADMIN },
      {
        name: 'Meera Patel',
        mobile: '9898033333',
        password: 'password123',
        role: Role.SALES_EXECUTIVE,
        branch_id: 'br-1',
      },
    );

    expect(res.success).toBe(true);
    expect(res.personType).toBe('STAFF');
    expect((res.data as { email: string | null }).email).toBeNull();
    expect(prisma.__tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: null,
          mobile: '+919898033333',
          role: Role.SALES_EXECUTIVE,
        }),
      }),
    );
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [{ mobile: '9898033333' }, { mobile: '+919898033333' }, { mobile: '919898033333' }],
      },
    });
    expect(prisma.__tx.employeeBranch.createMany).toHaveBeenCalledTimes(1);
  });

  it('deduplicates duplicate active EmployeeBranch rows when listing staff users', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u-pooja',
        name: 'Pooja Patel (Sales Exec)',
        email: 'sales@sara.com',
        mobile: '+919898011122',
        role: Role.SALES_EXECUTIVE,
        employee_code: 'EMP-SE-001',
        status: Status.ACTIVE,
        last_login_at: null,
        created_at: new Date('2026-11-01T10:00:00Z'),
        branchAssignments: [
          {
            id: 'eb-1',
            branch_id: 'br-dan',
            role: Role.SALES_EXECUTIVE,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_at: new Date('2026-11-01T10:00:00Z'),
            branch: {
              id: 'br-dan',
              code: 'DAN',
              name: 'SARA Gandevikar Jewellers - Gold Section',
              city: 'Vadodara',
              status: Status.ACTIVE,
            },
          },
          {
            id: 'eb-2',
            branch_id: 'br-dan',
            role: Role.SALES_EXECUTIVE,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_at: new Date('2026-11-02T10:00:00Z'),
            branch: {
              id: 'br-dan',
              code: 'DAN',
              name: 'SARA Gandevikar Jewellers - Gold Section',
              city: 'Vadodara',
              status: Status.ACTIVE,
            },
          },
        ],
      },
      {
        id: 'u-bm',
        name: 'Amit Desai (Manager)',
        email: 'manager@sara.com',
        mobile: '+919898022233',
        role: Role.MANAGER,
        employee_code: 'EMP-BM-001',
        status: Status.ACTIVE,
        last_login_at: null,
        created_at: new Date('2026-11-01T10:00:00Z'),
        branchAssignments: [
          {
            id: 'eb-bm-1',
            branch_id: 'br-wag',
            role: Role.MANAGER,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_at: new Date('2026-11-01T10:00:00Z'),
            branch: {
              id: 'br-wag',
              code: 'WAG',
              name: 'Waghodia Road',
              city: 'Vadodara',
              status: Status.ACTIVE,
            },
          },
          {
            id: 'eb-bm-2',
            branch_id: 'br-wag',
            role: Role.MANAGER,
            is_primary: false,
            status: AssignmentStatus.ACTIVE,
            assigned_at: new Date('2026-11-02T10:00:00Z'),
            branch: {
              id: 'br-wag',
              code: 'WAG',
              name: 'Waghodia Road',
              city: 'Vadodara',
              status: Status.ACTIVE,
            },
          },
          {
            id: 'eb-bm-3',
            branch_id: 'br-dan',
            role: Role.MANAGER,
            is_primary: false,
            status: AssignmentStatus.ACTIVE,
            assigned_at: new Date('2026-11-03T10:00:00Z'),
            branch: {
              id: 'br-dan',
              code: 'DAN',
              name: 'SARA Gandevikar Jewellers - Gold Section',
              city: 'Vadodara',
              status: Status.ACTIVE,
            },
          },
        ],
      },
    ]);
    prisma.user.count.mockResolvedValue(2);

    const res = await service.listStaffUsers(
      { userId: 'super-1', role: Role.SUPER_ADMIN },
      {},
    );

    const items = res.data as Array<{
      id: string;
      assignedBranches: Array<{ branchId: string; code: string; isPrimary: boolean }>;
    }>;

    expect(res.success).toBe(true);
    expect(items).toHaveLength(2);
    expect(items[0].assignedBranches).toHaveLength(1);
    expect(items[0].assignedBranches[0]).toMatchObject({
      branchId: 'br-dan',
      code: 'DAN',
      isPrimary: true,
    });
    expect(items[1].assignedBranches).toHaveLength(2);
    expect(items[1].assignedBranches.map((branch) => branch.code)).toEqual(['WAG', 'DAN']);
  });

  it('blocks ADMIN from stopping or reactivating even non-admin staff (Super Admin only)', async () => {
    await expect(
      service.updateStaffStatus(
        { userId: 'adm-actor', role: Role.ADMIN },
        'sales-1',
        { status: Status.INACTIVE, reason: 'Left organisation' },
      ),
    ).rejects.toThrow(ForbiddenException);

    prisma.user.findUnique.mockResolvedValue({
      id: 'sales-1',
      role: Role.SALES_EXECUTIVE,
      status: Status.ACTIVE,
      branchAssignments: [],
    });

    await expect(
      service.updateStaffUser(
        { userId: 'adm-actor', role: Role.ADMIN },
        'sales-1',
        { status: Status.INACTIVE },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks SUPER_ADMIN from stopping their own active account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'super-1',
      role: Role.SUPER_ADMIN,
      status: Status.ACTIVE,
      branchAssignments: [],
      temporaryPermissions: [],
    });

    await expect(
      service.updateStaffStatus(
        { userId: 'super-1', role: Role.SUPER_ADMIN },
        'super-1',
        { status: Status.INACTIVE },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('stops a leaving employee, disables rights, ends branch roster, and logs offboarding (Super Admin)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'sales-1',
      name: 'Pooja Patel',
      role: Role.SALES_EXECUTIVE,
      status: Status.ACTIVE,
      branchAssignments: [
        {
          id: 'eb-1',
          branch_id: 'br-dan',
          department_id: null,
          selling_counter_id: null,
          role: Role.SALES_EXECUTIVE,
          is_primary: true,
          status: AssignmentStatus.ACTIVE,
          branch: { id: 'br-dan', code: 'DAN', name: 'Gold Section', status: Status.ACTIVE },
        },
      ],
      temporaryPermissions: [
        { id: 'tp-1', permission_type: 'SPECIAL_DAY_BILLING', is_enabled: true },
      ],
    });

    prisma.__tx.user.findUnique.mockResolvedValue({
      id: 'sales-1',
      name: 'Pooja Patel',
      email: 'sales@sara.com',
      mobile: '9876543202',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE01',
      status: Status.INACTIVE,
      created_at: new Date('2026-10-01T00:00:00Z'),
      branchAssignments: [
        {
          id: 'eb-1',
          branch_id: 'br-dan',
          role: Role.SALES_EXECUTIVE,
          is_primary: false,
          status: AssignmentStatus.ENDED,
          effective_to: new Date('2026-11-29T10:00:00Z'),
          branch: { id: 'br-dan', code: 'DAN', name: 'Gold Section', city: 'Vadodara', status: Status.ACTIVE },
        },
      ],
      temporaryPermissions: [],
    });

    const res = await service.updateStaffStatus(
      { userId: 'super-1', role: Role.SUPER_ADMIN },
      'sales-1',
      { status: Status.INACTIVE, reason: 'Resigned from organization' },
    );

    expect(res.success).toBe(true);
    expect(
      (res.data as { previousBranches: Array<{ code: string }> }).previousBranches.map(
        (b) => b.code,
      ),
    ).toEqual(['DAN']);
    expect(prisma.__tx.user.update).toHaveBeenCalledWith({
      where: { id: 'sales-1' },
      data: { status: Status.INACTIVE },
    });
    expect(prisma.__tx.employeeTemporaryPermission.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { employee_id: 'sales-1', is_enabled: true },
        data: expect.objectContaining({
          is_enabled: false,
          disabled_by_id: 'super-1',
        }),
      }),
    );
    expect(prisma.__tx.employeeBranch.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { employee_id: 'sales-1', status: AssignmentStatus.ACTIVE },
        data: expect.objectContaining({
          status: AssignmentStatus.ENDED,
          is_primary: false,
        }),
      }),
    );
    expect(prisma.__tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'EMPLOYEE_OFFBOARDED_STOPPED',
          record_id: 'sales-1',
        }),
      }),
    );
  });

  it('reactivates returning employee after 1 month, restores previous branches, and leaves special rights OFF', async () => {
    const leftAt = new Date('2026-10-29T10:00:00Z');
    prisma.user.findUnique.mockResolvedValue({
      id: 'sales-1',
      name: 'Pooja Patel',
      role: Role.SALES_EXECUTIVE,
      status: Status.INACTIVE,
      branchAssignments: [
        {
          id: 'eb-old',
          branch_id: 'br-dan',
          department_id: 'dept-1',
          selling_counter_id: 'cnt-1',
          role: Role.SALES_EXECUTIVE,
          is_primary: true,
          status: AssignmentStatus.ENDED,
          effective_to: leftAt,
          branch: { id: 'br-dan', code: 'DAN', name: 'Gold Section', status: Status.ACTIVE },
        },
      ],
      temporaryPermissions: [],
    });

    prisma.__tx.user.findUnique.mockResolvedValue({
      id: 'sales-1',
      name: 'Pooja Patel',
      email: 'sales@sara.com',
      mobile: '9876543202',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE01',
      status: Status.ACTIVE,
      created_at: new Date('2026-10-01T00:00:00Z'),
      branchAssignments: [
        {
          id: 'eb-new',
          branch_id: 'br-dan',
          role: Role.SALES_EXECUTIVE,
          is_primary: true,
          status: AssignmentStatus.ACTIVE,
          effective_to: null,
          branch: { id: 'br-dan', code: 'DAN', name: 'Gold Section', city: 'Vadodara', status: Status.ACTIVE },
        },
      ],
      temporaryPermissions: [],
    });

    const res = await service.updateStaffStatus(
      { userId: 'super-1', role: Role.SUPER_ADMIN },
      'sales-1',
      { status: Status.ACTIVE, reason: 'Rejoined after 1 month' },
    );

    expect(res.success).toBe(true);
    expect(prisma.__tx.user.update).toHaveBeenCalledWith({
      where: { id: 'sales-1' },
      data: { status: Status.ACTIVE },
    });
    expect(prisma.__tx.employeeBranch.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          employee_id: 'sales-1',
          branch_id: 'br-dan',
          department_id: 'dept-1',
          selling_counter_id: 'cnt-1',
          role: Role.SALES_EXECUTIVE,
          status: AssignmentStatus.ACTIVE,
          assigned_by_admin_id: 'super-1',
        }),
      ],
    });
    expect(prisma.__tx.employeeTemporaryPermission.updateMany).not.toHaveBeenCalled();
    expect(prisma.__tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'EMPLOYEE_REJOINED_ACTIVATED',
          record_id: 'sales-1',
        }),
      }),
    );
  });

  it('returns branch stints and audit events in getStaffLifecycleHistory', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'sales-1',
      name: 'Pooja Patel',
      role: Role.SALES_EXECUTIVE,
      employee_code: 'EMP-SE01',
      status: Status.ACTIVE,
      branchAssignments: [
        {
          id: 'eb-2',
          role: Role.SALES_EXECUTIVE,
          is_primary: true,
          status: AssignmentStatus.ACTIVE,
          effective_from: new Date('2026-11-29T10:00:00Z'),
          effective_to: null,
          branch: { id: 'br-dan', code: 'DAN', name: 'Gold Section', city: 'Vadodara' },
          assigned_by_admin: { id: 'super-1', name: 'Super Admin', employee_code: 'EMP-ADM01' },
        },
      ],
    });

    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'log-1',
        action: 'EMPLOYEE_REJOINED_ACTIVATED',
        reason: 'Rejoined after 1 month',
        old_values: { status: Status.INACTIVE },
        new_values: { status: Status.ACTIVE },
        created_at: new Date('2026-11-29T10:00:00Z'),
        user: { id: 'super-1', name: 'Super Admin', role: Role.SUPER_ADMIN, employee_code: 'EMP-ADM01' },
      },
    ]);

    const res = await service.getStaffLifecycleHistory('sales-1');

    expect(res.success).toBe(true);
    expect(res.data.branchStints).toHaveLength(1);
    expect(res.data.events).toHaveLength(1);
    expect(res.data.events[0].action).toBe('EMPLOYEE_REJOINED_ACTIVATED');
  });
});
