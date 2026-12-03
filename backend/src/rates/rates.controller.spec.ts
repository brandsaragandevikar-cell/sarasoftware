import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, it, expect } from 'vitest';
import { Role } from '@prisma/client';
import { RatesController } from './rates.controller';
import { RolesGuard } from '../auth/guards/roles.guard';

function createMockContext(handlerName: keyof RatesController, role: Role): ExecutionContext {
  const handler = RatesController.prototype[handlerName];
  return {
    getHandler: () => handler,
    getClass: () => RatesController,
    switchToHttp: () => ({
      getRequest: () => ({ user: { userId: 'u-1', role } }),
    }),
  } as unknown as ExecutionContext;
}

describe('RatesController RBAC', () => {
  const guard = new RolesGuard(new Reflector());
  const allowedEditors: Role[] = [Role.SUPER_ADMIN, Role.PRICE_MANAGER, Role.MANAGER];
  const viewOnlyRoles: Role[] = [
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.PRODUCT_MANAGER,
    Role.CASHIER,
    Role.SALES_EXECUTIVE,
  ];

  it.each(allowedEditors)('allows %s to create and update metal rates', (role) => {
    expect(guard.canActivate(createMockContext('create', role))).toBe(true);
    expect(guard.canActivate(createMockContext('update', role))).toBe(true);
  });

  it.each(viewOnlyRoles)('blocks view-only role %s from creating or updating metal rates', (role) => {
    expect(() => guard.canActivate(createMockContext('create', role))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(createMockContext('update', role))).toThrow(ForbiddenException);
  });
});
