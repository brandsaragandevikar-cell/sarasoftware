import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isCustomerBranch } from '../src/config/branches.ts';

describe('branches shown to customers', () => {
  it('hides the staff-only MAIN branch and keeps the showrooms', () => {
    const codes = ['DAN', 'MAIN', 'ALK', 'SIL', 'WAG', ' main '];
    assert.deepEqual(codes.filter((code) => isCustomerBranch({ code })), ['DAN', 'ALK', 'SIL', 'WAG']);
  });
  it('keeps a branch without a code', () => {
    assert.equal(isCustomerBranch({}), true);
  });
});
