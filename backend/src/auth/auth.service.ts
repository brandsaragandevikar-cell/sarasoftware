import { Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { AssignmentStatus, Status, User } from '@prisma/client';
import { JwtPayload } from '../common/interfaces/jwt.interface';
import { dedupeActiveBranchAssignments } from '../common/utils/branch-access.util';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';

export type UserWithoutPassword = Omit<User, 'password_hash'>;

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private prisma: PrismaService,
    @Optional() private permissionsService?: PermissionsService,
  ) {}

  private get perms() {
    return this.permissionsService ?? new PermissionsService(this.prisma);
  }

  async validateUser(identifier: string, pass: string): Promise<UserWithoutPassword | null> {
    const user = await this.usersService.findByIdentifier(identifier);
    if (!user) {
      return null;
    }
    if (user.status !== Status.ACTIVE) {
      throw new UnauthorizedException('Your account has been deactivated. Contact Admin.');
    }
    if (await bcrypt.compare(pass, user.password_hash)) {
      const { password_hash: _password_hash, ...result } = user;
      return result;
    }
    return null;
  }

  private async getUserAssignedBranches(userId: string, role?: string) {
    const now = new Date();
    const assignments = await this.prisma.employeeBranch.findMany({
      where: {
        employee_id: userId,
        status: AssignmentStatus.ACTIVE,
        effective_from: { lte: now },
        OR: [{ effective_to: null }, { effective_to: { gte: now } }],
      },
      orderBy: [{ is_primary: 'desc' }, { created_at: 'asc' }],
      include: {
        branch: { select: { id: true, code: true, name: true, city: true, status: true } },
      },
    });

    return dedupeActiveBranchAssignments(assignments, role).map((a) => ({
      assignmentId: a.id,
      branchId: a.branch.id,
      code: a.branch.code,
      name: a.branch.name,
      city: a.branch.city,
      role: a.role,
      isPrimary: a.is_primary,
    }));
  }

  async login(user: UserWithoutPassword) {
    const payload: JwtPayload = {
      ...(user.email ? { email: user.email } : {}),
      sub: user.id,
      role: user.role,
    };
    const [assignedBranches, specialPermissions] = await Promise.all([
      this.getUserAssignedBranches(user.id, user.role),
      this.prisma.employeeTemporaryPermission
        ? this.perms.getActiveSpecialPermissions(user.id)
        : Promise.resolve([]),
    ]);
    return {
      access_token: this.jwtService.sign(payload),
      user: {
        ...user,
        assignedBranches,
        specialPermissions,
      },
    };
  }

  async getMe(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user || user.status !== Status.ACTIVE) {
      throw new UnauthorizedException('Account not found or inactive');
    }
    const { password_hash: _password_hash, ...safeUser } = user;
    const [assignedBranches, specialPermissions] = await Promise.all([
      this.getUserAssignedBranches(user.id, user.role),
      this.prisma.employeeTemporaryPermission
        ? this.perms.getActiveSpecialPermissions(user.id)
        : Promise.resolve([]),
    ]);
    return {
      ...safeUser,
      assignedBranches,
      specialPermissions,
    };
  }
}
