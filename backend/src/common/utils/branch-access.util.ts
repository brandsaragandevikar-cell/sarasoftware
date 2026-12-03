import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { AssignmentStatus, Role, Status } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface BranchActor {
  userId: string;
  role: string;
}

export const GLOBAL_ADMIN_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN];
export const SUPERVISOR_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER];
export const SINGLE_BRANCH_ROLES: Role[] = [
  Role.SALES_EXECUTIVE,
  Role.CASHIER,
  Role.PURCHASE_OPERATOR,
  Role.BARCODE_OPERATOR,
];
export const PURCHASE_COST_VIEWER_ROLES: Role[] = [
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.SUPERVISOR,
  Role.MANAGER,
  Role.PURCHASE_OPERATOR,
];

export function isGlobalAdmin(role: string): boolean {
  return role === Role.SUPER_ADMIN || role === Role.ADMIN;
}

export function isSupervisorRole(role: string): boolean {
  return SUPERVISOR_ROLES.includes(role as Role);
}

export function canViewPurchaseCost(role: string): boolean {
  return PURCHASE_COST_VIEWER_ROLES.includes(role as Role);
}

export function isSingleBranchRole(role: string): boolean {
  return (
    role === Role.SALES_EXECUTIVE ||
    role === Role.CASHIER ||
    role === Role.PURCHASE_OPERATOR ||
    role === Role.BARCODE_OPERATOR
  );
}

/**
 * Resolves the MAIN Gold Hub branch (`is_main_hub = true`, falling back to code 'GLD').
 */
export async function resolveMainHubBranch(prisma: PrismaService) {
  const hub = await prisma.branch.findFirst({
    where: {
      status: Status.ACTIVE,
      OR: [{ is_main_hub: true }, { code: 'GLD' }],
    },
    orderBy: [{ is_main_hub: 'desc' }, { created_at: 'asc' }],
  });
  if (!hub) {
    throw new BadRequestException('MAIN Gold Section branch is not configured');
  }
  return hub;
}

/**
 * Deduplicates EmployeeBranch assignments by branch ID for the specified statuses,
 * keeping primary entries first and respecting single-branch roles.
 */
export function dedupeBranchAssignments<
  T extends {
    branch_id?: string;
    branch?: { id: string; status?: Status } | null;
    is_primary?: boolean;
    status?: AssignmentStatus;
  },
>(
  assignments: T[],
  role?: string,
  allowedStatuses: AssignmentStatus[] = [AssignmentStatus.ACTIVE],
): T[] {
  const seenBranchIds = new Set<string>();
  const unique: T[] = [];

  const sorted = [...assignments].sort((a, b) => Number(Boolean(b.is_primary)) - Number(Boolean(a.is_primary)));
  for (const item of sorted) {
    if (item.status && !allowedStatuses.includes(item.status)) continue;
    if (item.branch && item.branch.status && item.branch.status !== Status.ACTIVE) continue;

    const branchId = item.branch?.id || item.branch_id;
    if (!branchId || seenBranchIds.has(branchId)) continue;
    seenBranchIds.add(branchId);
    unique.push(item);

    if (role && isSingleBranchRole(role)) {
      break;
    }
  }

  return unique;
}

/**
 * Deduplicates active EmployeeBranch assignments by branch ID, keeping primary/earliest entries first.
 */
export function dedupeActiveBranchAssignments<
  T extends {
    branch_id?: string;
    branch?: { id: string; status?: Status } | null;
    is_primary?: boolean;
    status?: AssignmentStatus;
  },
>(assignments: T[], role?: string): T[] {
  return dedupeBranchAssignments(assignments, role, [AssignmentStatus.ACTIVE]);
}

/**
 * Returns active branch IDs for a branch-scoped staff member, or null for global admins.
 */
export async function getAuthorizedBranchIds(
  prisma: PrismaService,
  actor: BranchActor,
): Promise<string[] | null> {
  if (isGlobalAdmin(actor.role)) {
    return null;
  }

  const now = new Date();
  const assignments = await prisma.employeeBranch.findMany({
    where: {
      employee_id: actor.userId,
      status: AssignmentStatus.ACTIVE,
      effective_from: { lte: now },
      OR: [{ effective_to: null }, { effective_to: { gte: now } }],
    },
    orderBy: [{ is_primary: 'desc' }, { created_at: 'asc' }],
    select: { branch_id: true },
  });

  const branchIds = Array.from(new Set(assignments.map((a) => a.branch_id)));
  if (branchIds.length === 0) {
    throw new ForbiddenException(
      'You have no active branch assignment. Please contact Admin to assign a showroom branch.',
    );
  }
  return branchIds;
}

/**
 * Resolves a single target branch for write operations (scheme open, invoice, payment),
 * ensuring branch-scoped staff cannot operate outside their assigned branches.
 */
export async function resolveAuthorizedBranchId(
  prisma: PrismaService,
  actor: BranchActor,
  requestedBranchId?: string,
): Promise<string> {
  const authorizedIds = await getAuthorizedBranchIds(prisma, actor);

  if (authorizedIds !== null) {
    const targetBranchId = requestedBranchId || authorizedIds[0];
    if (!authorizedIds.includes(targetBranchId)) {
      throw new ForbiddenException('Access denied: you are not assigned to the selected branch.');
    }
    const branch = await prisma.branch.findUnique({ where: { id: targetBranchId } });
    if (!branch || branch.status !== Status.ACTIVE) {
      throw new BadRequestException('Selected branch is invalid or inactive');
    }
    return targetBranchId;
  }

  if (!requestedBranchId) {
    throw new BadRequestException('branch_id is required');
  }

  const branch = await prisma.branch.findUnique({ where: { id: requestedBranchId } });
  if (!branch || branch.status !== Status.ACTIVE) {
    throw new BadRequestException('Selected branch is invalid or inactive');
  }
  return branch.id;
}
