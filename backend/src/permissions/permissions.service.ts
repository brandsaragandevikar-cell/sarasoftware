import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role, SpecialPermissionType, Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface SpecialPermissionDetail {
  id: string;
  permissionType: SpecialPermissionType;
  isEnabled: boolean;
  enabledAt: Date | null;
  enabledBy: { id: string; name: string; employeeCode: string | null } | null;
  disabledAt: Date | null;
  disabledBy: { id: string; name: string; employeeCode: string | null } | null;
  reason: string | null;
  updatedAt: Date;
}

/**
 * Central service managing temporary employee permissions and real-time DB enforcement.
 */
@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Returns active temporary permission keys directly from PostgreSQL (never stale JWT claims).
   */
  async getActiveSpecialPermissions(employeeId: string): Promise<SpecialPermissionType[]> {
    const rows = await this.prisma.employeeTemporaryPermission.findMany({
      where: {
        employee_id: employeeId,
        is_enabled: true,
        employee: { status: Status.ACTIVE },
      },
      select: { permission_type: true },
    });
    return rows.map((r) => r.permission_type);
  }

  /**
   * Returns full state + audit metadata for an employee's temporary permissions.
   */
  async getEmployeePermissionDetails(employeeId: string): Promise<SpecialPermissionDetail[]> {
    const rows = await this.prisma.employeeTemporaryPermission.findMany({
      where: { employee_id: employeeId },
      include: {
        enabled_by: { select: { id: true, name: true, employee_code: true } },
        disabled_by: { select: { id: true, name: true, employee_code: true } },
      },
      orderBy: { permission_type: 'asc' },
    });
    return rows.map((r) => ({
      id: r.id,
      permissionType: r.permission_type,
      isEnabled: r.is_enabled,
      enabledAt: r.enabled_at,
      enabledBy: r.enabled_by
        ? { id: r.enabled_by.id, name: r.enabled_by.name, employeeCode: r.enabled_by.employee_code }
        : null,
      disabledAt: r.disabled_at,
      disabledBy: r.disabled_by
        ? { id: r.disabled_by.id, name: r.disabled_by.name, employeeCode: r.disabled_by.employee_code }
        : null,
      reason: r.reason,
      updatedAt: r.updated_at,
    }));
  }

  /**
   * Checks live PostgreSQL state so revocation takes effect on the very next API request.
   */
  async hasActivePermission(
    employeeId: string,
    permissionType: SpecialPermissionType,
  ): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: employeeId },
      select: { id: true, status: true },
    });
    if (!user || user.status !== Status.ACTIVE) {
      return false;
    }

    const row = await this.prisma.employeeTemporaryPermission.findUnique({
      where: {
        employee_id_permission_type: {
          employee_id: employeeId,
          permission_type: permissionType,
        },
      },
      select: { is_enabled: true },
    });
    return Boolean(row?.is_enabled);
  }

  /**
   * Enforces temporary special permission ONLY when actor is a Sales Executive.
   */
  async assertSalesExecutivePermission(
    actor: { userId: string; role: string },
    permissionType: SpecialPermissionType,
    actionDescription: string,
  ): Promise<void> {
    if (actor.role !== Role.SALES_EXECUTIVE) {
      return;
    }

    const allowed = await this.hasActivePermission(actor.userId, permissionType);
    if (!allowed) {
      throw new ForbiddenException(
        `Special-Day permission (${permissionType}) is OFF. ${actionDescription} is blocked unless Super Admin enables it for you.`,
      );
    }
  }

  /**
   * Exclusively allows Super Admin to toggle temporary special-day billing permission for a Sales Executive.
   */
  async toggleSpecialPermission(
    actor: { userId: string; role: string },
    targetEmployeeId: string,
    permissionType: SpecialPermissionType,
    isEnabled: boolean,
    reason?: string,
  ) {
    if (actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException(
        'Only Super Admin can enable or disable temporary Special-Day Billing permissions.',
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetEmployeeId },
      select: { id: true, name: true, role: true, status: true, employee_code: true },
    });
    if (!target) {
      throw new NotFoundException(`Employee '${targetEmployeeId}' not found`);
    }
    if (target.role !== Role.SALES_EXECUTIVE) {
      throw new BadRequestException(
        `Temporary permission ${permissionType} can only be granted to Sales Executive accounts`,
      );
    }

    const cleanReason = reason?.trim() || null;
    const now = new Date();

    const saved = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.employeeTemporaryPermission.findUnique({
        where: {
          employee_id_permission_type: {
            employee_id: targetEmployeeId,
            permission_type: permissionType,
          },
        },
      });

      const updated = await tx.employeeTemporaryPermission.upsert({
        where: {
          employee_id_permission_type: {
            employee_id: targetEmployeeId,
            permission_type: permissionType,
          },
        },
        update: {
          is_enabled: isEnabled,
          ...(isEnabled
            ? { enabled_by_id: actor.userId, enabled_at: now }
            : { disabled_by_id: actor.userId, disabled_at: now }),
          ...(cleanReason !== null ? { reason: cleanReason } : {}),
        },
        create: {
          employee_id: targetEmployeeId,
          permission_type: permissionType,
          is_enabled: isEnabled,
          enabled_by_id: isEnabled ? actor.userId : null,
          enabled_at: isEnabled ? now : null,
          disabled_by_id: isEnabled ? null : actor.userId,
          disabled_at: isEnabled ? null : now,
          reason: cleanReason,
        },
        include: {
          enabled_by: { select: { id: true, name: true, employee_code: true } },
          disabled_by: { select: { id: true, name: true, employee_code: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          user_id: actor.userId,
          action: isEnabled ? 'SPECIAL_PERMISSION_ENABLED' : 'SPECIAL_PERMISSION_DISABLED',
          record_type: 'EmployeeTemporaryPermission',
          record_id: updated.id,
          old_values: {
            employeeId: target.id,
            employeeName: target.name,
            permissionType,
            isEnabled: existing?.is_enabled ?? false,
          },
          new_values: {
            employeeId: target.id,
            employeeName: target.name,
            permissionType,
            isEnabled,
            changedAt: now.toISOString(),
          },
          reason:
            cleanReason ||
            `${permissionType} turned ${isEnabled ? 'ON' : 'OFF'} for ${target.name} by Super Admin`,
        },
      });

      return updated;
    });

    return {
      success: true,
      message: `${permissionType} turned ${isEnabled ? 'ON' : 'OFF'} for ${target.name}`,
      data: {
        id: saved.id,
        employeeId: target.id,
        permissionType: saved.permission_type,
        isEnabled: saved.is_enabled,
        enabledAt: saved.enabled_at,
        enabledBy: saved.enabled_by
          ? { id: saved.enabled_by.id, name: saved.enabled_by.name, employeeCode: saved.enabled_by.employee_code }
          : null,
        disabledAt: saved.disabled_at,
        disabledBy: saved.disabled_by
          ? { id: saved.disabled_by.id, name: saved.disabled_by.name, employeeCode: saved.disabled_by.employee_code }
          : null,
        reason: saved.reason,
        updatedAt: saved.updated_at,
      },
    };
  }
}
