import 'reflect-metadata';
import { Role } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { DashboardController } from './dashboard.controller';
import { OverviewQueryDto, SalesQueryDto } from './dto/dashboard-query.dto';

describe('DashboardController', () => {
  it('is open to the four roles that may see sales figures, and to nobody else', () => {
    expect(Reflect.getMetadata(ROLES_KEY, DashboardController)).toEqual([Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER]);
    for (const name of ['overview', 'sales'] as const) expect(Reflect.getMetadata(ROLES_KEY, DashboardController.prototype[name])).toBeUndefined();
  });

  it('asks for the signed-in person, with 30 days and 1 month when nothing is chosen', async () => {
    const service = { overview: vi.fn(), sales: vi.fn() };
    const controller = new DashboardController(service as never);
    const user = { userId: 'u', role: Role.MANAGER };
    await controller.overview({ user }, new OverviewQueryDto());
    await controller.sales({ user }, new SalesQueryDto());
    expect(service.overview).toHaveBeenCalledWith(user, 30);
    expect(service.sales).toHaveBeenCalledWith(user, '1M');
  });

  it('refuses any other period', () => {
    const wrong = (dto: new () => object, value: object) => validateSync(plainToInstance(dto, value)).length > 0;
    expect(wrong(OverviewQueryDto, { days: '90' })).toBe(false);
    expect(wrong(OverviewQueryDto, { days: '31' })).toBe(true);
    expect(wrong(OverviewQueryDto, { days: 'x' })).toBe(true);
    expect(wrong(SalesQueryDto, { range: '1Y' })).toBe(false);
    expect(wrong(SalesQueryDto, { range: '2Y' })).toBe(true);
  });
});
