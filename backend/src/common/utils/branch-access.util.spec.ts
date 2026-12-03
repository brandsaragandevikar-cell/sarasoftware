import { AssignmentStatus, Role, Status } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  dedupeActiveBranchAssignments,
  isSingleBranchRole,
} from './branch-access.util';

interface MockAssignment {
  id: string;
  branch_id: string;
  is_primary: boolean;
  status: AssignmentStatus;
  branch: {
    id: string;
    code: string;
    status: Status;
  };
}

const createAssignment = (
  id: string,
  branchId: string,
  code: string,
  overrides: Partial<Pick<MockAssignment, 'is_primary' | 'status'>> & {
    branchStatus?: Status;
  } = {},
): MockAssignment => ({
  id,
  branch_id: branchId,
  is_primary: overrides.is_primary ?? false,
  status: overrides.status ?? AssignmentStatus.ACTIVE,
  branch: {
    id: branchId,
    code,
    status: overrides.branchStatus ?? Status.ACTIVE,
  },
});

describe('branch-access.util', () => {
  it('identifies single-branch roles accurately', () => {
    expect(isSingleBranchRole(Role.SALES_EXECUTIVE)).toBe(true);
    expect(isSingleBranchRole(Role.CASHIER)).toBe(true);
    expect(isSingleBranchRole(Role.MANAGER)).toBe(false);
    expect(isSingleBranchRole(Role.ADMIN)).toBe(false);
    expect(isSingleBranchRole(Role.SUPER_ADMIN)).toBe(false);
  });

  it('deduplicates repeated active assignments for the same branch and prefers primary', () => {
    const assignments: MockAssignment[] = [
      createAssignment('eb-1', 'br-dan', 'DAN', { is_primary: false }),
      createAssignment('eb-2', 'br-dan', 'DAN', { is_primary: true }),
    ];

    const result = dedupeActiveBranchAssignments(assignments, Role.SALES_EXECUTIVE);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('eb-2');
    expect(result[0].is_primary).toBe(true);
  });

  it('collapses multiple active branches to one entry for single-branch roles', () => {
    const assignments: MockAssignment[] = [
      createAssignment('eb-1', 'br-wag', 'WAG', { is_primary: false }),
      createAssignment('eb-2', 'br-dan', 'DAN', { is_primary: true }),
    ];

    const result = dedupeActiveBranchAssignments(assignments, Role.CASHIER);

    expect(result).toHaveLength(1);
    expect(result[0].branch_id).toBe('br-dan');
    expect(result[0].is_primary).toBe(true);
  });

  it('keeps distinct active branches for multi-branch roles while ignoring ended rows', () => {
    const assignments: MockAssignment[] = [
      createAssignment('eb-1', 'br-wag', 'WAG', { is_primary: true }),
      createAssignment('eb-2', 'br-wag', 'WAG', { is_primary: false }),
      createAssignment('eb-3', 'br-dan', 'DAN', { is_primary: false }),
      createAssignment('eb-4', 'br-old', 'OLD', { status: AssignmentStatus.ENDED }),
    ];

    const result = dedupeActiveBranchAssignments(assignments, Role.MANAGER);

    expect(result.map((item) => item.branch.code)).toEqual(['WAG', 'DAN']);
  });
});
