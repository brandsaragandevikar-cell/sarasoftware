import { Injectable, NotFoundException, BadRequestException, ForbiddenException, ConflictException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Status, AssignmentStatus, Role } from '@prisma/client';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';
import { AssignEmployeeDto, TransferEmployeeDto } from './dto/staff-assignment.dto';
import { getAuthorizedBranchIds, isSingleBranchRole } from '../common/utils/branch-access.util';
import { WebsiteRevalidator } from '../website/website-revalidator.service';

const BRANCH_OPERATIONAL_ROLES: Role[] = [
  Role.SALES_EXECUTIVE,
  Role.CASHIER,
  Role.MANAGER,
  Role.SUPERVISOR,
  Role.PURCHASE_OPERATOR,
  Role.BARCODE_OPERATOR,
  Role.PRODUCT_MANAGER,
  Role.PRICE_MANAGER,
];

function isAdminTierRole(role: Role): boolean {
  return role === Role.SUPER_ADMIN || role === Role.ADMIN;
}

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly websiteRevalidator?: WebsiteRevalidator,
  ) {}

  /** Showroom details are cached by the website (Contact, Our Stores); ask it to refresh. */
  private refreshWebsite() {
    void this.websiteRevalidator?.refresh(['branches']);
  }

  async create(dto: CreateBranchDto) {
    let code = dto.code?.toUpperCase().trim();
    if (!code) {
      // Auto generate 3-4 letter code from name
      const words = dto.name.replace(/[^a-zA-Z0-9 ]/g, '').split(' ').filter(Boolean);
      code = words.map(w => w[0]).join('').slice(0, 4).toUpperCase();
      if (code.length < 3) {
        code = `BR${Math.floor(10 + Math.random() * 90)}`;
      }
    }

    // Ensure code is unique
    const existing = await this.prisma.branch.findUnique({ where: { code } });
    if (existing) {
      code = `${code.slice(0, 3)}${Math.floor(1 + Math.random() * 9)}`;
    }

    await this.assertSlugAvailable(dto.slug, null);

    const created = await this.prisma.branch.create({
      data: {
        ...dto,
        code,
      },
    });
    this.refreshWebsite();
    return created;
  }

  /** Branch web addresses (/stores/<slug>) must be unique. */
  private async assertSlugAvailable(slug: string | null | undefined, branchId: string | null) {
    if (!slug) return;
    const clash = await this.prisma.branch.findFirst({
      where: { slug, ...(branchId ? { NOT: { id: branchId } } : {}) },
      select: { name: true },
    });
    if (clash) throw new ConflictException(`Web address '${slug}' is already used by ${clash.name}`);
  }

  /** `websiteOnly`: only branches ticked "Show on website & app" (customer-facing lists). */
  async findAll(status?: Status, options: { websiteOnly?: boolean } = {}) {
    const branches = await this.prisma.branch.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(options.websiteOnly ? { show_on_website: true } : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        employeeAssignments: {
          where: {
            status: AssignmentStatus.ACTIVE,
            employee: {
              status: Status.ACTIVE,
              role: { notIn: [Role.SUPER_ADMIN, Role.ADMIN] },
            },
          },
          include: {
            employee: {
              select: { id: true, name: true, email: true, mobile: true, role: true, employee_code: true, status: true },
            },
          },
        },
        _count: {
          select: { schemes: true, payments: true, products: true },
        },
      },
    });

    return branches.map((b) => {
      const seenEmployeeIds = new Set<string>();
      const uniqueAssignments = b.employeeAssignments.filter((a) => {
        if (isAdminTierRole(a.role) || isAdminTierRole(a.employee.role)) return false;
        if (seenEmployeeIds.has(a.employee_id)) return false;
        seenEmployeeIds.add(a.employee_id);
        return true;
      });

      const countByRole = (targetRole: Role) =>
        uniqueAssignments.filter((a) => a.role === targetRole).length;

      return {
        id: b.id,
        code: b.code,
        name: b.name,
        address: b.address,
        city: b.city,
        phone: b.phone,
        status: b.status,
        createdAt: b.created_at,
        is_main_hub: b.is_main_hub,
        slug: b.slug,
        whatsapp: b.whatsapp,
        email: b.email,
        opening_hours: b.opening_hours,
        map_url: b.map_url,
        latitude: b.latitude,
        longitude: b.longitude,
        image_url: b.image_url,
        website_description: b.website_description,
        counts: {
          schemes: b._count.schemes,
          payments: b._count.payments,
          products: b._count.products,
          salesExecutives: countByRole(Role.SALES_EXECUTIVE),
          cashiers: countByRole(Role.CASHIER),
          managers: countByRole(Role.MANAGER),
          supervisors: countByRole(Role.SUPERVISOR),
          purchaseOperators: countByRole(Role.PURCHASE_OPERATOR),
          barcodeOperators: countByRole(Role.BARCODE_OPERATOR),
          productManagers: countByRole(Role.PRODUCT_MANAGER),
          priceManagers: countByRole(Role.PRICE_MANAGER),
          totalStaff: uniqueAssignments.length,
        },
      };
    });
  }

  async findOne(id: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id },
      include: {
        _count: {
          select: { products: true, schemes: true, payments: true },
        },
      },
    });

    if (!branch) {
      throw new NotFoundException(`Branch with ID ${id} not found`);
    }

    return branch;
  }

  async update(id: string, dto: UpdateBranchDto) {
    await this.findOne(id);
    await this.assertSlugAvailable(dto.slug, id);

    const updated = await this.prisma.branch.update({
      where: { id },
      data: dto,
    });
    this.refreshWebsite();
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    const removed = await this.prisma.branch.update({
      where: { id },
      data: { status: Status.INACTIVE },
    });
    this.refreshWebsite();
    return removed;
  }

  /**
   * Get staff members assigned to a specific branch, grouped by role (Spec Section 6.1)
   */
  async getBranchStaffRoster(branchId: string, actor?: { userId: string; role: string }) {
    await this.findOne(branchId);

    if (actor && actor.role === Role.MANAGER) {
      const allowedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      if (allowedBranchIds && !allowedBranchIds.includes(branchId)) {
        throw new ForbiddenException('Access denied to unauthorized branch roster');
      }
    }

    const assignments = await this.prisma.employeeBranch.findMany({
      where: {
        branch_id: branchId,
        status: AssignmentStatus.ACTIVE,
        employee: {
          status: Status.ACTIVE,
          role: { notIn: [Role.SUPER_ADMIN, Role.ADMIN] },
        },
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            email: true,
            mobile: true,
            role: true,
            employee_code: true,
            status: true,
          },
        },
      },
      orderBy: { created_at: 'asc' },
    });

    const roleBuckets: Record<string, any[]> = {
      [Role.SALES_EXECUTIVE]: [],
      [Role.CASHIER]: [],
      [Role.MANAGER]: [],
      [Role.SUPERVISOR]: [],
      [Role.PURCHASE_OPERATOR]: [],
      [Role.BARCODE_OPERATOR]: [],
      [Role.PRODUCT_MANAGER]: [],
      [Role.PRICE_MANAGER]: [],
    };
    const seenEmployeeIds = new Set<string>();

    assignments.forEach((a) => {
      if (
        isAdminTierRole(a.role) ||
        isAdminTierRole(a.employee.role) ||
        a.employee.status !== Status.ACTIVE
      ) {
        return;
      }
      if (seenEmployeeIds.has(a.employee.id)) return;
      seenEmployeeIds.add(a.employee.id);

      const staffMember = {
        assignmentId: a.id,
        employeeId: a.employee.id,
        name: a.employee.name,
        email: a.employee.email,
        mobile: a.employee.mobile,
        employeeCode: a.employee.employee_code || 'STAFF',
        assignedRole: a.role,
        isPrimary: a.is_primary,
        effectiveFrom: a.effective_from,
      };

      if (roleBuckets[a.role]) {
        roleBuckets[a.role].push(staffMember);
      }
    });

    return {
      success: true,
      branchId,
      salesExecutives: roleBuckets[Role.SALES_EXECUTIVE],
      cashiers: roleBuckets[Role.CASHIER],
      managers: roleBuckets[Role.MANAGER],
      supervisors: roleBuckets[Role.SUPERVISOR],
      purchaseOperators: roleBuckets[Role.PURCHASE_OPERATOR],
      barcodeOperators: roleBuckets[Role.BARCODE_OPERATOR],
      productManagers: roleBuckets[Role.PRODUCT_MANAGER],
      priceManagers: roleBuckets[Role.PRICE_MANAGER],
      totalCount: seenEmployeeIds.size,
    };
  }

  /**
   * Assign employee to branch (Spec Section 6.2)
   */
  async assignEmployee(
    adminActor: string | { userId: string; role: string },
    dto: AssignEmployeeDto,
  ) {
    const adminUserId = typeof adminActor === 'string' ? adminActor : adminActor.userId;

    const branch = await this.findOne(dto.branch_id);
    const employee = await this.prisma.user.findUnique({
      where: { id: dto.employee_id },
    });

    if (!employee) {
      throw new NotFoundException(`Employee with ID ${dto.employee_id} not found`);
    }

    if (isAdminTierRole(employee.role) || isAdminTierRole(dto.role)) {
      throw new BadRequestException(
        'Super Admin and Admin accounts have global network access and cannot be added to branch rosters.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Check if already assigned to this branch
      const existing = await tx.employeeBranch.findFirst({
        where: {
          branch_id: dto.branch_id,
          employee_id: dto.employee_id,
          status: AssignmentStatus.ACTIVE,
        },
      });

      if (existing) {
        throw new BadRequestException(`${employee.name} is already assigned to ${branch.name}`);
      }

      // Single-branch roles can only hold one active branch assignment at a time
      if (isSingleBranchRole(dto.role)) {
        await tx.employeeBranch.updateMany({
          where: {
            employee_id: dto.employee_id,
            status: AssignmentStatus.ACTIVE,
          },
          data: {
            status: AssignmentStatus.ENDED,
            effective_to: new Date(),
            is_primary: false,
          },
        });
      } else if (dto.is_primary !== false) {
        await tx.employeeBranch.updateMany({
          where: {
            employee_id: dto.employee_id,
            status: AssignmentStatus.ACTIVE,
            is_primary: true,
          },
          data: { is_primary: false },
        });
      }

      // Update employee's primary role if needed
      if (employee.role !== dto.role) {
        await tx.user.update({
          where: { id: employee.id },
          data: { role: dto.role },
        });
      }

      const assignment = await tx.employeeBranch.create({
        data: {
          branch_id: dto.branch_id,
          employee_id: dto.employee_id,
          role: dto.role,
          is_primary: isSingleBranchRole(dto.role) ? true : dto.is_primary !== false,
          status: AssignmentStatus.ACTIVE,
          assigned_by_admin_id: adminUserId,
        },
        include: {
          branch: { select: { name: true, code: true } },
          employee: { select: { name: true, employee_code: true } },
        },
      });

      return {
        success: true,
        message: `Assigned ${employee.name} as ${dto.role} to ${branch.name}`,
        data: assignment,
      };
    });
  }

  /**
   * Transfer employee between branches with effective date & reason (Spec Section 6.3)
   */
  async transferEmployee(
    adminActor: string | { userId: string; role: string },
    dto: TransferEmployeeDto,
  ) {
    const adminUserId = typeof adminActor === 'string' ? adminActor : adminActor.userId;
    const adminRole = typeof adminActor === 'string' ? Role.SUPER_ADMIN : adminActor.role;

    const employee = await this.prisma.user.findUnique({
      where: { id: dto.employee_id },
      include: {
        branchAssignments: {
          where: { status: AssignmentStatus.ACTIVE },
          include: { branch: true },
        },
      },
    });

    if (!employee) {
      throw new NotFoundException(`Employee with ID ${dto.employee_id} not found`);
    }

    if (
      adminRole !== Role.SUPER_ADMIN &&
      (employee.role === Role.SUPER_ADMIN || employee.role === Role.ADMIN)
    ) {
      throw new ForbiddenException('Only Super Admin can transfer Admin accounts');
    }

    const destinationBranch = await this.findOne(dto.destination_branch_id);

    const currentAssignment = employee.branchAssignments[0];
    if (!currentAssignment) {
      throw new BadRequestException('Employee currently has no active branch assignment to transfer from');
    }

    if (currentAssignment.branch_id === dto.destination_branch_id) {
      throw new BadRequestException(`Employee is already assigned to ${destinationBranch.name}`);
    }

    const effectiveDate = dto.effective_date ? new Date(dto.effective_date) : new Date();

    return this.prisma.$transaction(async (tx) => {
      // 1. End current active assignment(s) on source/destination branch to prevent duplicates
      await tx.employeeBranch.updateMany({
        where: {
          employee_id: employee.id,
          status: AssignmentStatus.ACTIVE,
          ...(isSingleBranchRole(employee.role)
            ? {}
            : { branch_id: { in: [currentAssignment.branch_id, dto.destination_branch_id] } }),
        },
        data: {
          status: AssignmentStatus.ENDED,
          effective_to: effectiveDate,
          is_primary: false,
        },
      });

      // 2. Create new branch assignment
      await tx.employeeBranch.create({
        data: {
          branch_id: dto.destination_branch_id,
          employee_id: employee.id,
          role: currentAssignment.role,
          is_primary: true,
          status: AssignmentStatus.ACTIVE,
          effective_from: effectiveDate,
          assigned_by_admin_id: adminUserId,
        },
      });

      // 3. Record permanent transfer history
      const historyRecord = await tx.employeeBranchTransferHistory.create({
        data: {
          employee_id: employee.id,
          from_branch_id: currentAssignment.branch_id,
          to_branch_id: dto.destination_branch_id,
          role_at_transfer: currentAssignment.role,
          effective_at: effectiveDate,
          reason: dto.reason || 'Branch reassignment by Admin',
          transferred_by_admin_id: adminUserId,
        },
        include: {
          from_branch: { select: { name: true, code: true } },
          to_branch: { select: { name: true, code: true } },
          employee: { select: { name: true, employee_code: true } },
        },
      });

      // 4. Audit Log
      await tx.auditLog.create({
        data: {
          user_id: adminUserId,
          action: 'EMPLOYEE_BRANCH_TRANSFER',
          record_type: 'EmployeeBranch',
          record_id: employee.id,
          old_values: { branchId: currentAssignment.branch_id, branchName: currentAssignment.branch.name },
          new_values: { branchId: destinationBranch.id, branchName: destinationBranch.name },
          reason: dto.reason,
        },
      });

      return {
        success: true,
        message: `Successfully transferred ${employee.name} from ${currentAssignment.branch.name} to ${destinationBranch.name}`,
        data: historyRecord,
      };
    });
  }

  /**
   * Get employee transfer history
   */
  async getTransferHistory(employeeId?: string, actor?: { userId: string; role: string }) {
    const where: any = {};
    if (employeeId) {
      where.employee_id = employeeId;
    }
    if (actor && actor.role === Role.MANAGER) {
      const allowedBranchIds = await getAuthorizedBranchIds(this.prisma, actor);
      if (allowedBranchIds) {
        where.OR = [
          { from_branch_id: { in: allowedBranchIds } },
          { to_branch_id: { in: allowedBranchIds } },
        ];
      }
    }

    const history = await this.prisma.employeeBranchTransferHistory.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        employee: { select: { id: true, name: true, employee_code: true, email: true } },
        from_branch: { select: { id: true, name: true, code: true } },
        to_branch: { select: { id: true, name: true, code: true } },
        transferred_by_admin: { select: { id: true, name: true } },
      },
    });

    return {
      success: true,
      data: history.map((h) => ({
        id: h.id,
        employeeId: h.employee.id,
        employeeName: h.employee.name,
        employeeCode: h.employee.employee_code || 'STAFF',
        fromBranch: h.from_branch.name,
        fromBranchCode: h.from_branch.code,
        toBranch: h.to_branch.name,
        toBranchCode: h.to_branch.code,
        role: h.role_at_transfer,
        effectiveAt: h.effective_at,
        reason: h.reason,
        transferredBy: h.transferred_by_admin.name,
        createdAt: h.created_at,
      })),
    };
  }

  /**
   * Get all active staff users eligible for branch assignment
   */
  async getAvailableStaff() {
    const staff = await this.prisma.user.findMany({
      where: {
        role: {
          in: BRANCH_OPERATIONAL_ROLES,
        },
        status: Status.ACTIVE,
      },
      select: {
        id: true,
        name: true,
        email: true,
        mobile: true,
        role: true,
        employee_code: true,
        branchAssignments: {
          where: { status: AssignmentStatus.ACTIVE },
          include: { branch: { select: { id: true, name: true, code: true } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    return {
      success: true,
      data: staff.map((s) => ({
        id: s.id,
        name: s.name,
        email: s.email,
        mobile: s.mobile,
        role: s.role,
        employeeCode: s.employee_code || 'STAFF',
        currentBranch: s.branchAssignments[0]?.branch || null,
      })),
    };
  }
}
