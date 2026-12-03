import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignmentStatus,
  Prisma,
  RegistrationSource,
  Role,
  SpecialPermissionType,
  Status,
} from '@prisma/client';
import { PermissionsService } from '../permissions/permissions.service';
import * as bcrypt from 'bcrypt';
import {
  getPhoneLookupVariants,
  INVALID_MOBILE_MESSAGE,
  isValidIndianMobile,
  normalizePhone,
} from '../common/utils/phone.util';
import {
  dedupeActiveBranchAssignments,
  dedupeBranchAssignments,
  isSingleBranchRole,
} from '../common/utils/branch-access.util';
import { CreateUserDto } from './dto/create-user.dto';
import {
  ToggleSpecialPermissionDto,
  UpdateUserDto,
  UpdateUserStatusDto,
  UserQueryDto,
} from './dto/update-user.dto';

const BRANCH_REQUIRED_ROLES: Role[] = [
  Role.MANAGER,
  Role.SUPERVISOR,
  Role.PURCHASE_OPERATOR,
  Role.BARCODE_OPERATOR,
  Role.SALES_EXECUTIVE,
  Role.CASHIER,
];
const ADMIN_TIER_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN];

const EMPLOYEE_CODE_PREFIX: Partial<Record<Role, string>> = {
  SUPER_ADMIN: 'EMP-SADM',
  ADMIN: 'EMP-ADM',
  SUPERVISOR: 'EMP-SUP',
  MANAGER: 'EMP-MGR',
  PURCHASE_OPERATOR: 'EMP-PO',
  BARCODE_OPERATOR: 'EMP-BO',
  SALES_EXECUTIVE: 'EMP-SE',
  CASHIER: 'EMP-CS',
  PRODUCT_MANAGER: 'EMP-PM',
  PRICE_MANAGER: 'EMP-PR',
  VIEWER: 'EMP-VW',
};

@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    @Optional() private permissionsService?: PermissionsService,
  ) {}

  private get perms() {
    return this.permissionsService ?? new PermissionsService(this.prisma);
  }

  async create(data: Prisma.UserCreateInput) {
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(data.password_hash, salt);

    return this.prisma.user.create({
      data: {
        ...data,
        password_hash,
      },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async findByIdentifier(identifier: string) {
    const clean = identifier.trim();
    const phoneVariants = getPhoneLookupVariants(clean);
    return this.prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: clean, mode: 'insensitive' } },
          ...phoneVariants.map((mobile) => ({ mobile })),
        ],
      },
    });
  }

  async findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
    });
  }

  /**
   * Enforces role hierarchy:
   * Only SUPER_ADMIN can create/edit/deactivate ADMIN or SUPER_ADMIN accounts.
   */
  private assertCanManageTargetRole(actorRole: string, targetRole: Role) {
    if (actorRole !== Role.SUPER_ADMIN && ADMIN_TIER_ROLES.includes(targetRole)) {
      throw new ForbiddenException(
        'Only Super Admin can create, modify, or assign Admin / Super Admin accounts.',
      );
    }
  }

  private async generateEmployeeCode(role: Role): Promise<string> {
    const prefix = EMPLOYEE_CODE_PREFIX[role] || 'EMP-STF';
    const count = await this.prisma.user.count({
      where: { employee_code: { startsWith: prefix } },
    });
    let seq = count + 1;
    // Ensure uniqueness even after deletions/manual codes
    for (let i = 0; i < 20; i++) {
      const candidate = `${prefix}-${String(seq + i).padStart(3, '0')}`;
      const exists = await this.prisma.user.findUnique({ where: { employee_code: candidate } });
      if (!exists) return candidate;
    }
    return `${prefix}-${Date.now().toString().slice(-4)}`;
  }

  private resolveTargetBranchIds(dto: { branch_id?: string; branch_ids?: string[]; role?: Role }): string[] {
    const list = new Set<string>();
    if (dto.branch_id?.trim()) list.add(dto.branch_id.trim());
    if (Array.isArray(dto.branch_ids)) {
      dto.branch_ids.forEach((id) => {
        if (id?.trim()) list.add(id.trim());
      });
    }
    const ids = Array.from(list);

    if (dto.role && isSingleBranchRole(dto.role) && ids.length > 1) {
      throw new BadRequestException(
        `${dto.role.replace(/_/g, ' ')} can only be assigned to a single primary branch.`,
      );
    }

    return ids;
  }

  /**
   * Returns the most recent batch of ENDED assignments (e.g. from when an employee left),
   * deduplicated across active branches and respecting single-branch roles.
   */
  private getLatestEndedBranchAssignments<
    T extends {
      branch_id?: string;
      branch?: { id: string; status?: Status } | null;
      is_primary?: boolean;
      status?: AssignmentStatus;
      effective_to?: Date | string | null;
      created_at?: Date | string;
    },
  >(rawAssignments: T[], role: string): T[] {
    const endedAssignments = rawAssignments.filter(
      (a) => a.status === AssignmentStatus.ENDED && (!a.branch?.status || a.branch.status === Status.ACTIVE),
    );
    if (endedAssignments.length === 0) return [];

    const sortedEnded = [...endedAssignments].sort(
      (a, b) =>
        new Date(b.effective_to || b.created_at || 0).getTime() -
        new Date(a.effective_to || a.created_at || 0).getTime(),
    );
    const latestEndedTime = sortedEnded[0].effective_to
      ? new Date(sortedEnded[0].effective_to).getTime()
      : null;
    const latestBatch = latestEndedTime
      ? sortedEnded.filter(
          (a) => a.effective_to && Math.abs(new Date(a.effective_to).getTime() - latestEndedTime) <= 5000,
        )
      : [sortedEnded[0]];

    return dedupeBranchAssignments(latestBatch, role, [AssignmentStatus.ENDED]);
  }

  private formatStaffUser(user: any) {
    const rawAssignments: any[] = Array.isArray(user.branchAssignments) ? user.branchAssignments : [];
    const activeRaw = rawAssignments.filter((a) => !a.status || a.status === AssignmentStatus.ACTIVE);

    const activeAssignments = dedupeActiveBranchAssignments(activeRaw, user.role);

    const previousBranches: Array<{
      assignmentId: string;
      branchId: string;
      code?: string;
      name?: string;
      city?: string;
      assignedRole: Role;
      isPrimary: boolean;
      effectiveTo?: Date | null;
    }> = [];

    if (activeAssignments.length === 0) {
      const dedupedPrev = this.getLatestEndedBranchAssignments(rawAssignments, user.role);
      for (const a of dedupedPrev) {
        previousBranches.push({
          assignmentId: a.id,
          branchId: a.branch?.id || a.branch_id,
          code: a.branch?.code,
          name: a.branch?.name,
          city: a.branch?.city,
          assignedRole: a.role,
          isPrimary: a.is_primary,
          effectiveTo: a.effective_to || null,
        });
      }
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      employeeCode: user.employee_code,
      status: user.status,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      assignedBranches: activeAssignments.map((a: any) => ({
        assignmentId: a.id,
        branchId: a.branch?.id || a.branch_id,
        code: a.branch?.code,
        name: a.branch?.name,
        city: a.branch?.city,
        assignedRole: a.role,
        isPrimary: a.is_primary,
        effectiveFrom: a.effective_from,
      })),
      previousBranches,
      temporaryPermissions: (user.temporaryPermissions || []).map((p: any) => ({
        id: p.id,
        permissionType: p.permission_type,
        isEnabled: p.is_enabled,
        enabledAt: p.enabled_at,
        enabledBy: p.enabled_by
          ? { id: p.enabled_by.id, name: p.enabled_by.name, employeeCode: p.enabled_by.employee_code }
          : null,
        disabledAt: p.disabled_at,
        disabledBy: p.disabled_by
          ? { id: p.disabled_by.id, name: p.disabled_by.name, employeeCode: p.disabled_by.employee_code }
          : null,
        reason: p.reason,
        updatedAt: p.updated_at,
      })),
    };
  }

  async listStaffUsers(actor: { userId: string; role: string }, query: UserQueryDto) {
    const where: Prisma.UserWhereInput = {
      role: { not: Role.CUSTOMER },
    };

    if (query.role) {
      where.role = query.role;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.branchId) {
      where.branchAssignments = {
        some: {
          branch_id: query.branchId,
          status: AssignmentStatus.ACTIVE,
        },
      };
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { mobile: { contains: q } },
        { employee_code: { contains: q, mode: 'insensitive' } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: [{ created_at: 'desc' }],
      include: {
        branchAssignments: {
          orderBy: [{ status: 'asc' }, { effective_to: 'desc' }, { is_primary: 'desc' }, { created_at: 'asc' }],
          include: {
            branch: { select: { id: true, code: true, name: true, city: true } },
          },
        },
        temporaryPermissions: {
          include: {
            enabled_by: { select: { id: true, name: true, employee_code: true } },
            disabled_by: { select: { id: true, name: true, employee_code: true } },
          },
        },
      },
    });

    const formatted = users.map((u) => this.formatStaffUser(u));

    return {
      success: true,
      total: formatted.length,
      actorRole: actor.role,
      data: formatted,
    };
  }

  async getStaffUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        branchAssignments: {
          orderBy: [{ status: 'asc' }, { created_at: 'desc' }],
          include: {
            branch: { select: { id: true, code: true, name: true, city: true } },
          },
        },
        transferHistory: {
          orderBy: { created_at: 'desc' },
          include: {
            from_branch: { select: { id: true, code: true, name: true } },
            to_branch: { select: { id: true, code: true, name: true } },
            transferred_by_admin: { select: { id: true, name: true } },
          },
        },
        temporaryPermissions: {
          include: {
            enabled_by: { select: { id: true, name: true, employee_code: true } },
            disabled_by: { select: { id: true, name: true, employee_code: true } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return {
      success: true,
      data: {
        ...this.formatStaffUser(user),
        transferHistory: user.transferHistory.map((h) => ({
          id: h.id,
          fromBranch: h.from_branch.name,
          toBranch: h.to_branch.name,
          roleAtTransfer: h.role_at_transfer,
          effectiveAt: h.effective_at,
          reason: h.reason,
          transferredBy: h.transferred_by_admin.name,
        })),
      },
    };
  }

  /**
   * Unified Admin creation endpoint:
   * - If role === CUSTOMER -> creates/reuses Customer record with optional preferred branch.
   * - If role is Staff (MANAGER / SALES_EXECUTIVE / CASHIER / ADMIN / etc.) -> creates User + EmployeeBranch + AuditLog.
   */
  async createPersonByAdmin(actor: { userId: string; role: string }, dto: CreateUserDto) {
    this.assertCanManageTargetRole(actor.role, dto.role);

    if (!isValidIndianMobile(dto.mobile)) {
      throw new BadRequestException(INVALID_MOBILE_MESSAGE);
    }
    const normalizedMobile = normalizePhone(dto.mobile);

    // 1. Customer Creation Path
    if (dto.role === Role.CUSTOMER) {
      const branchIds = this.resolveTargetBranchIds(dto);
      const preferredBranchId = branchIds[0] || null;
      if (preferredBranchId) {
        const branch = await this.prisma.branch.findUnique({ where: { id: preferredBranchId } });
        if (!branch || branch.status !== Status.ACTIVE) {
          throw new BadRequestException('Selected preferred branch is invalid or inactive');
        }
      }

      const phoneVariants = getPhoneLookupVariants(dto.mobile);
      const existingCustomer = await this.prisma.customer.findFirst({
        where: { OR: phoneVariants.map((phone) => ({ phone })) },
        include: { preferred_branch: { select: { id: true, code: true, name: true, city: true } } },
      });

      if (existingCustomer) {
        return {
          success: true,
          personType: 'CUSTOMER',
          alreadyExists: true,
          message: `Customer already exists for ${existingCustomer.phone}; returning existing profile.`,
          data: {
            id: existingCustomer.id,
            fullName: existingCustomer.full_name || dto.name,
            phone: existingCustomer.phone,
            email: existingCustomer.email,
            role: Role.CUSTOMER,
            preferredBranch: existingCustomer.preferred_branch,
            registrationSource: existingCustomer.registration_source,
            isPhoneVerified: existingCustomer.is_phone_verified,
            status: existingCustomer.status,
          },
        };
      }

      const createdCustomer = await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({
          data: {
            phone: normalizedMobile,
            full_name: dto.name.trim(),
            email: dto.email?.trim().toLowerCase() || null,
            city: dto.city?.trim() || null,
            address: dto.address?.trim() || null,
            pincode: dto.pincode?.trim() || null,
            preferred_branch_id: preferredBranchId,
            registration_source: RegistrationSource.ADMIN_PANEL,
            created_by_employee_id: actor.userId,
            membership_tier: 'SARA Privilege Member',
            status: dto.status || Status.ACTIVE,
          },
          include: {
            preferred_branch: { select: { id: true, code: true, name: true, city: true } },
          },
        });

        await tx.auditLog.create({
          data: {
            user_id: actor.userId,
            action: 'CUSTOMER_CREATED_BY_ADMIN',
            record_type: 'Customer',
            record_id: customer.id,
            new_values: {
              phone: customer.phone,
              fullName: customer.full_name,
              preferredBranchId,
            },
            reason: `Customer created via Admin Panel (${actor.role})`,
          },
        });

        return customer;
      });

      return {
        success: true,
        personType: 'CUSTOMER',
        alreadyExists: false,
        message: `Customer ${createdCustomer.full_name} created successfully.`,
        data: {
          id: createdCustomer.id,
          fullName: createdCustomer.full_name,
          phone: createdCustomer.phone,
          email: createdCustomer.email,
          role: Role.CUSTOMER,
          preferredBranch: createdCustomer.preferred_branch,
          registrationSource: createdCustomer.registration_source,
          isPhoneVerified: createdCustomer.is_phone_verified,
          status: createdCustomer.status,
        },
      };
    }

    // 2. Staff / Admin Creation Path
    if (!dto.password || dto.password.length < 6) {
      throw new BadRequestException('Password (min 6 characters) is required for staff/admin accounts');
    }

    const targetBranchIds = this.resolveTargetBranchIds(dto);
    if (BRANCH_REQUIRED_ROLES.includes(dto.role) && targetBranchIds.length === 0) {
      throw new BadRequestException(
        `At least one showroom branch must be selected for ${dto.role.replace(/_/g, ' ')}`,
      );
    }

    if (targetBranchIds.length > 0) {
      const foundBranches = await this.prisma.branch.findMany({
        where: { id: { in: targetBranchIds }, status: Status.ACTIVE },
        select: { id: true },
      });
      if (foundBranches.length !== targetBranchIds.length) {
        throw new BadRequestException('One or more selected branches are invalid or inactive');
      }
    }

    const cleanEmail = dto.email?.trim().toLowerCase() || null;
    const phoneVariants = getPhoneLookupVariants(dto.mobile);
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(cleanEmail ? [{ email: { equals: cleanEmail, mode: 'insensitive' as const } }] : []),
          ...phoneVariants.map((mobile) => ({ mobile })),
          ...(dto.employee_code?.trim()
            ? [{ employee_code: dto.employee_code.trim().toUpperCase() }]
            : []),
        ],
      },
    });

    if (existingUser) {
      throw new ConflictException(
        'A staff user with this email, mobile number, or employee code already exists.',
      );
    }

    const employeeCode = dto.employee_code?.trim()
      ? dto.employee_code.trim().toUpperCase()
      : await this.generateEmployeeCode(dto.role);

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(dto.password, salt);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: dto.name.trim(),
          email: cleanEmail,
          mobile: normalizedMobile,
          password_hash: passwordHash,
          role: dto.role,
          employee_code: employeeCode,
          status: dto.status || Status.ACTIVE,
        },
      });

      if (targetBranchIds.length > 0) {
        await tx.employeeBranch.createMany({
          data: targetBranchIds.map((branchId, idx) => ({
            employee_id: user.id,
            branch_id: branchId,
            role: dto.role,
            is_primary: idx === 0,
            status: AssignmentStatus.ACTIVE,
            assigned_by_admin_id: actor.userId,
          })),
        });
      }

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: 'STAFF_USER_CREATED',
          record_type: 'User',
          record_id: user.id,
          new_values: {
            name: user.name,
            email: user.email,
            mobile: user.mobile,
            role: user.role,
            employeeCode: user.employee_code,
            branchIds: targetBranchIds,
          },
          reason: `Staff account created with role ${user.role}`,
        },
      });

      return tx.user.findUnique({
        where: { id: user.id },
        include: {
          branchAssignments: {
            where: { status: AssignmentStatus.ACTIVE },
            include: { branch: { select: { id: true, code: true, name: true, city: true } } },
          },
        },
      });
    });

    return {
      success: true,
      personType: 'STAFF',
      message: `${dto.role.replace(/_/g, ' ')} account created for ${createdUser?.name}.`,
      data: this.formatStaffUser(createdUser),
    };
  }

  async updateStaffUser(
    actor: { userId: string; role: string },
    targetUserId: string,
    dto: UpdateUserDto,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        branchAssignments: { where: { status: AssignmentStatus.ACTIVE } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`User with ID ${targetUserId} not found`);
    }

    this.assertCanManageTargetRole(actor.role, existing.role);
    if (dto.role) {
      if (dto.role === Role.CUSTOMER) {
        throw new BadRequestException('Cannot convert a Staff user into a Customer role');
      }
      this.assertCanManageTargetRole(actor.role, dto.role);
    }

    if (dto.status !== undefined && dto.status !== existing.status && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can change employee active or inactive status.');
    }

    if (targetUserId === actor.userId && dto.status === Status.INACTIVE) {
      throw new BadRequestException('You cannot deactivate your own active session account');
    }

    const nextRole = dto.role || existing.role;
    const isDeactivating = dto.status === Status.INACTIVE;
    const hasBranchUpdate = dto.branch_id !== undefined || dto.branch_ids !== undefined;
    const nextBranchIds = hasBranchUpdate
      ? this.resolveTargetBranchIds({
          branch_id: dto.branch_id,
          branch_ids: dto.branch_ids,
          role: nextRole,
        })
      : null;

    if (
      !isDeactivating &&
      hasBranchUpdate &&
      BRANCH_REQUIRED_ROLES.includes(nextRole) &&
      (!nextBranchIds || nextBranchIds.length === 0)
    ) {
      throw new BadRequestException(
        `At least one branch must remain assigned for ${nextRole.replace(/_/g, ' ')}`,
      );
    }

    if (nextBranchIds && nextBranchIds.length > 0) {
      const validBranches = await this.prisma.branch.findMany({
        where: { id: { in: nextBranchIds }, status: Status.ACTIVE },
        select: { id: true },
      });
      if (validBranches.length !== nextBranchIds.length) {
        throw new BadRequestException('One or more selected branches are invalid or inactive');
      }
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (dto.name !== undefined) updateData.name = dto.name.trim();
    if (dto.email !== undefined) {
      updateData.email = dto.email.trim().toLowerCase() || null;
    }
    if (dto.mobile !== undefined) {
      if (!isValidIndianMobile(dto.mobile)) {
        throw new BadRequestException(INVALID_MOBILE_MESSAGE);
      }
      const nextMobile = normalizePhone(dto.mobile);
      const variants = getPhoneLookupVariants(dto.mobile);
      const duplicate = await this.prisma.user.findFirst({
        where: {
          id: { not: targetUserId },
          OR: variants.map((mobile) => ({ mobile })),
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException('Another staff user already uses this mobile number.');
      }
      updateData.mobile = nextMobile;
    }
    if (dto.role !== undefined) updateData.role = dto.role;
    if (dto.status !== undefined) updateData.status = dto.status;
    if (dto.employee_code !== undefined) updateData.employee_code = dto.employee_code.trim().toUpperCase();
    if (dto.password) {
      const salt = await bcrypt.genSalt(10);
      updateData.password_hash = await bcrypt.hash(dto.password, salt);
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUserId },
        data: updateData,
      });

      if (isDeactivating) {
        await tx.employeeTemporaryPermission?.updateMany({
          where: { employee_id: targetUserId, is_enabled: true },
          data: {
            is_enabled: false,
            disabled_by_id: actor.userId,
            disabled_at: now,
            reason: 'Employee deactivated — temporary rights stopped',
          },
        });
        await tx.employeeBranch.updateMany({
          where: { employee_id: targetUserId, status: AssignmentStatus.ACTIVE },
          data: { status: AssignmentStatus.ENDED, effective_to: now, is_primary: false },
        });
      } else if (nextBranchIds !== null) {
        await tx.employeeBranch.updateMany({
          where: { employee_id: targetUserId, status: AssignmentStatus.ACTIVE },
          data: { status: AssignmentStatus.ENDED, effective_to: now },
        });

        if (nextBranchIds.length > 0) {
          await tx.employeeBranch.createMany({
            data: nextBranchIds.map((branchId, idx) => ({
              employee_id: targetUserId,
              branch_id: branchId,
              role: nextRole,
              is_primary: idx === 0,
              status: AssignmentStatus.ACTIVE,
              assigned_by_admin_id: actor.userId,
            })),
          });
        }
      } else if (dto.role && dto.role !== existing.role) {
        await tx.employeeBranch.updateMany({
          where: { employee_id: targetUserId, status: AssignmentStatus.ACTIVE },
          data: { role: dto.role },
        });
      }

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: isDeactivating ? 'EMPLOYEE_OFFBOARDED_STOPPED' : 'STAFF_USER_UPDATED',
          record_type: 'User',
          record_id: targetUserId,
          old_values: {
            role: existing.role,
            status: existing.status,
            branchIds: existing.branchAssignments.map((b) => b.branch_id),
          },
          new_values: {
            role: nextRole,
            status: dto.status || existing.status,
            branchIds: isDeactivating ? [] : nextBranchIds ?? existing.branchAssignments.map((b) => b.branch_id),
          },
          reason: isDeactivating
            ? 'Employee deactivated and rights stopped'
            : 'Staff user details or branch assignment updated',
        },
      });

      return tx.user.findUnique({
        where: { id: targetUserId },
        include: {
          branchAssignments: {
            orderBy: [{ status: 'asc' }, { effective_to: 'desc' }, { is_primary: 'desc' }, { created_at: 'asc' }],
            include: { branch: { select: { id: true, code: true, name: true, city: true } } },
          },
          temporaryPermissions: {
            include: {
              enabled_by: { select: { id: true, name: true, employee_code: true } },
              disabled_by: { select: { id: true, name: true, employee_code: true } },
            },
          },
        },
      });
    });

    return {
      success: true,
      message: 'User updated successfully',
      data: this.formatStaffUser(updated),
    };
  }

  async updateStaffStatus(
    actor: { userId: string; role: string },
    targetUserId: string,
    dto: UpdateUserStatusDto,
  ) {
    if (actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only Super Admin can stop a leaving employee or reactivate a returning employee.',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        branchAssignments: {
          orderBy: [{ status: 'asc' }, { effective_to: 'desc' }, { is_primary: 'desc' }, { created_at: 'asc' }],
          include: { branch: { select: { id: true, code: true, name: true, status: true } } },
        },
        temporaryPermissions: { where: { is_enabled: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`User with ID ${targetUserId} not found`);
    }
    if (existing.role === Role.CUSTOMER) {
      throw new BadRequestException('Customer status is managed through Customer controls');
    }
    if (targetUserId === actor.userId && dto.status !== Status.ACTIVE) {
      throw new BadRequestException('You cannot stop your own active Super Admin account');
    }

    const now = new Date();
    const isStopping = dto.status === Status.INACTIVE;

    let branchesToAssign: Array<{
      branchId: string;
      departmentId: string | null;
      sellingCounterId: string | null;
      isPrimary: boolean;
    }> = [];

    if (!isStopping) {
      const explicitBranchIds =
        dto.branch_id !== undefined || dto.branch_ids !== undefined
          ? this.resolveTargetBranchIds({
              branch_id: dto.branch_id,
              branch_ids: dto.branch_ids,
              role: existing.role,
            })
          : null;

      if (explicitBranchIds !== null) {
        if (explicitBranchIds.length > 0) {
          const validBranches = await this.prisma.branch.findMany({
            where: { id: { in: explicitBranchIds }, status: Status.ACTIVE },
            select: { id: true },
          });
          if (validBranches.length !== explicitBranchIds.length) {
            throw new BadRequestException('One or more selected branches are invalid or inactive');
          }
          branchesToAssign = explicitBranchIds.map((branchId, idx) => ({
            branchId,
            departmentId: null,
            sellingCounterId: null,
            isPrimary: idx === 0,
          }));
        }
      } else if (dto.restore_previous_branches !== false) {
        const activeExisting = existing.branchAssignments.filter((a) => a.status === AssignmentStatus.ACTIVE);
        if (activeExisting.length === 0) {
          const dedupedBatch = this.getLatestEndedBranchAssignments(
            existing.branchAssignments,
            existing.role,
          );
          branchesToAssign = dedupedBatch.map((a, idx) => ({
            branchId: a.branch_id,
            departmentId: a.department_id || null,
            sellingCounterId: a.selling_counter_id || null,
            isPrimary: idx === 0 || Boolean(a.is_primary),
          }));
        }
      }

      const activeBranchCount =
        explicitBranchIds !== null
          ? branchesToAssign.length
          : existing.branchAssignments.filter((a) => a.status === AssignmentStatus.ACTIVE).length +
            branchesToAssign.length;

      if (BRANCH_REQUIRED_ROLES.includes(existing.role) && activeBranchCount === 0) {
        throw new BadRequestException(
          `Select at least one active branch before reactivating ${existing.role.replace(/_/g, ' ')}.`,
        );
      }
    }

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUserId },
        data: { status: dto.status },
      });

      const activeBefore = existing.branchAssignments.filter((a) => a.status === AssignmentStatus.ACTIVE);
      const stoppedPermTypes = (existing.temporaryPermissions || []).map((p) => p.permission_type);

      if (isStopping) {
        await tx.employeeTemporaryPermission?.updateMany({
          where: { employee_id: targetUserId, is_enabled: true },
          data: {
            is_enabled: false,
            disabled_by_id: actor.userId,
            disabled_at: now,
            reason: dto.reason?.trim() || 'Employee left organization — all rights stopped',
          },
        });

        await tx.employeeBranch.updateMany({
          where: { employee_id: targetUserId, status: AssignmentStatus.ACTIVE },
          data: {
            status: AssignmentStatus.ENDED,
            effective_to: now,
            is_primary: false,
          },
        });

        await tx.auditLog.create({
          data: {
            user_id: actor.userId,
            action: 'EMPLOYEE_OFFBOARDED_STOPPED',
            record_type: 'User',
            record_id: targetUserId,
            old_values: {
              status: existing.status,
              activeBranchIds: activeBefore.map((b) => b.branch_id),
              activePermissions: stoppedPermTypes,
            },
            new_values: {
              status: Status.INACTIVE,
              activeBranchIds: [],
              activePermissions: [],
            },
            reason: dto.reason?.trim() || 'Employee left organization — access and rights stopped by Super Admin',
          },
        });
      } else {
        if (branchesToAssign.length > 0) {
          await tx.employeeBranch.updateMany({
            where: { employee_id: targetUserId, status: AssignmentStatus.ACTIVE },
            data: { status: AssignmentStatus.ENDED, effective_to: now, is_primary: false },
          });

          await tx.employeeBranch.createMany({
            data: branchesToAssign.map((b, idx) => ({
              employee_id: targetUserId,
              branch_id: b.branchId,
              department_id: b.departmentId,
              selling_counter_id: b.sellingCounterId,
              role: existing.role,
              is_primary: idx === 0,
              effective_from: now,
              status: AssignmentStatus.ACTIVE,
              assigned_by_admin_id: actor.userId,
            })),
          });
        }

        await tx.auditLog.create({
          data: {
            user_id: actor.userId,
            action: 'EMPLOYEE_REJOINED_ACTIVATED',
            record_type: 'User',
            record_id: targetUserId,
            old_values: { status: existing.status },
            new_values: {
              status: Status.ACTIVE,
              assignedBranchIds: branchesToAssign.map((b) => b.branchId),
              temporaryRightsReset: true,
            },
            reason: dto.reason?.trim() || 'Employee rejoined organization — account reactivated by Super Admin',
          },
        });
      }

      return tx.user.findUnique({
        where: { id: targetUserId },
        include: {
          branchAssignments: {
            orderBy: [{ status: 'asc' }, { effective_to: 'desc' }, { is_primary: 'desc' }, { created_at: 'asc' }],
            include: { branch: { select: { id: true, code: true, name: true, city: true } } },
          },
          temporaryPermissions: {
            include: {
              enabled_by: { select: { id: true, name: true, employee_code: true } },
              disabled_by: { select: { id: true, name: true, employee_code: true } },
            },
          },
        },
      });
    });

    const formatted = updatedUser ? this.formatStaffUser(updatedUser) : { id: targetUserId, status: dto.status };
    const stoppedPermsCount = (existing.temporaryPermissions || []).length;

    return {
      success: true,
      message: isStopping
        ? `${existing.name} stopped. Login blocked, branch roster ended, and ${stoppedPermsCount} special permission(s) revoked.`
        : `${existing.name} reactivated for work. Temporary special permissions remain OFF until enabled.`,
      data: formatted,
    };
  }

  async getStaffLifecycleHistory(targetUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      include: {
        branchAssignments: {
          orderBy: [{ created_at: 'desc' }],
          include: {
            branch: { select: { id: true, code: true, name: true, city: true } },
            assigned_by_admin: { select: { id: true, name: true, employee_code: true } },
          },
        },
      },
    });
    if (!user) {
      throw new NotFoundException(`User with ID ${targetUserId} not found`);
    }

    const auditEntries = await this.prisma.auditLog.findMany({
      where: {
        record_type: 'User',
        record_id: targetUserId,
      },
      orderBy: { created_at: 'desc' },
      take: 30,
      include: {
        user: { select: { id: true, name: true, role: true, employee_code: true } },
      },
    });

    return {
      success: true,
      data: {
        user: {
          id: user.id,
          name: user.name,
          role: user.role,
          employeeCode: user.employee_code,
          status: user.status,
        },
        branchStints: user.branchAssignments.map((a) => ({
          id: a.id,
          branchId: a.branch.id,
          branchCode: a.branch.code,
          branchName: a.branch.name,
          role: a.role,
          isPrimary: a.is_primary,
          status: a.status,
          effectiveFrom: a.effective_from,
          effectiveTo: a.effective_to,
          assignedBy: a.assigned_by_admin.name,
        })),
        events: auditEntries.map((e) => ({
          id: e.id,
          action: e.action,
          reason: e.reason,
          oldValues: e.old_values,
          newValues: e.new_values,
          createdAt: e.created_at,
          actorName: e.user?.name || 'System',
          actorCode: e.user?.employee_code || null,
        })),
      },
    };
  }

  async toggleSpecialPermission(
    actor: { userId: string; role: string },
    targetUserId: string,
    dto: ToggleSpecialPermissionDto,
  ) {
    return this.perms.toggleSpecialPermission(
      actor,
      targetUserId,
      dto.permission_type || SpecialPermissionType.SPECIAL_DAY_BILLING,
      dto.is_enabled,
      dto.reason,
    );
  }
}
