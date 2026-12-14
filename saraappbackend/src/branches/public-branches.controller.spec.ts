import { describe, it, expect, vi } from 'vitest';
import { Status } from '@prisma/client';
import { PublicBranchesController } from './public-branches.controller';
import { BranchesService } from './branches.service';

function setup() {
  const prisma = { branch: { findMany: vi.fn(async () => []) } };
  const service = new BranchesService(prisma as never);
  return { controller: new PublicBranchesController(service), prisma };
}

describe('PublicBranchesController (customer branch list)', () => {
  it('lists only active branches ticked "Show on website & app"', async () => {
    const { controller, prisma } = setup();
    await controller.findAll();
    expect(prisma.branch.findMany.mock.calls[0][0].where).toEqual({ status: Status.ACTIVE, show_on_website: true });
  });

  it('staff hub can include staff-only branches', async () => {
    const { controller, prisma } = setup();
    await controller.findAll('true');
    expect(prisma.branch.findMany.mock.calls[0][0].where).toEqual({ status: Status.ACTIVE });
  });
});
