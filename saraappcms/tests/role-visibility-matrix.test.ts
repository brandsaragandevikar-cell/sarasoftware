import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canViewSettingsRoleMatrix,
  ROLE_MATRIX_COLUMNS,
  ROLE_VISIBILITY_ROWS,
  type RoleMatrixRoleId,
} from '../src/config/role-visibility-matrix.ts';

const EXPECTED_VISIBILITY: Record<string, readonly RoleMatrixRoleId[]> = {
  'Dashboard & Role View': [
    'ADMIN',
    'PURCHASE_OPERATOR',
    'BARCODE_OPERATOR',
    'PRICE_MANAGER',
    'BRANCH_MANAGER',
    'SUPERVISOR',
    'PRODUCT_MANAGER',
    'CASHIER',
    'SALES_EXECUTIVE',
  ],
  'Live Rates (View)': ['ADMIN', 'PRICE_MANAGER', 'BRANCH_MANAGER'],
  Categories: ['ADMIN', 'PRODUCT_MANAGER'],
  Collections: ['ADMIN', 'PRODUCT_MANAGER'],
  Recommendations: ['ADMIN', 'PRODUCT_MANAGER'],
  Products: ['ADMIN', 'PRODUCT_MANAGER'],
  'Jewellery Schemes': ['ADMIN', 'BRANCH_MANAGER', 'SUPERVISOR'],
  'Jewellery Bills': ['ADMIN', 'BRANCH_MANAGER', 'SUPERVISOR', 'CASHIER', 'SALES_EXECUTIVE'],
  'Purchase Inward': ['ADMIN', 'PURCHASE_OPERATOR', 'BRANCH_MANAGER', 'SUPERVISOR'],
  'Barcode Dept': ['ADMIN', 'BARCODE_OPERATOR', 'BRANCH_MANAGER', 'SUPERVISOR'],
  'Selling Counter': ['ADMIN', 'BRANCH_MANAGER', 'SUPERVISOR', 'CASHIER', 'SALES_EXECUTIVE'],
  'Stock & Trace': [
    'ADMIN',
    'PURCHASE_OPERATOR',
    'BARCODE_OPERATOR',
    'BRANCH_MANAGER',
    'SUPERVISOR',
    'CASHIER',
    'SALES_EXECUTIVE',
  ],
  'Suppliers & Counters': ['ADMIN', 'PURCHASE_OPERATOR'],
  'Customers & 360°': ['ADMIN'],
  'Users & Staff': ['ADMIN'],
  Branches: ['ADMIN', 'BRANCH_MANAGER', 'SUPERVISOR'],
  Settings: [
    'ADMIN',
    'PURCHASE_OPERATOR',
    'BARCODE_OPERATOR',
    'PRICE_MANAGER',
    'BRANCH_MANAGER',
    'SUPERVISOR',
    'PRODUCT_MANAGER',
    'CASHIER',
    'SALES_EXECUTIVE',
  ],
};

describe('canViewSettingsRoleMatrix', () => {
  it('allows only SUPER_ADMIN and ADMIN roles', () => {
    assert.equal(canViewSettingsRoleMatrix('SUPER_ADMIN'), true);
    assert.equal(canViewSettingsRoleMatrix('ADMIN'), true);

    assert.equal(canViewSettingsRoleMatrix('SUPERVISOR'), false);
    assert.equal(canViewSettingsRoleMatrix('MANAGER'), false);
    assert.equal(canViewSettingsRoleMatrix('PURCHASE_OPERATOR'), false);
    assert.equal(canViewSettingsRoleMatrix('BARCODE_OPERATOR'), false);
    assert.equal(canViewSettingsRoleMatrix('PRICE_MANAGER'), false);
    assert.equal(canViewSettingsRoleMatrix('PRODUCT_MANAGER'), false);
    assert.equal(canViewSettingsRoleMatrix('CASHIER'), false);
    assert.equal(canViewSettingsRoleMatrix('SALES_EXECUTIVE'), false);
    assert.equal(canViewSettingsRoleMatrix('VIEWER'), false);
    assert.equal(canViewSettingsRoleMatrix(undefined), false);
  });
});

describe('ROLE_MATRIX_COLUMNS and ROLE_VISIBILITY_ROWS', () => {
  it('defines the 9 hierarchy roles in exact order from 01 to 09', () => {
    assert.deepEqual(
      ROLE_MATRIX_COLUMNS.map((col) => `${col.code}:${col.label}`),
      [
        '01:Admin',
        '02:Purchase Operator',
        '03:Barcode Operator',
        '04:Price Manager',
        '05:Branch Manager',
        '06:Supervisor',
        '07:Product Manager',
        '08:Cashier',
        '09:Sales Executive',
      ],
    );
  });

  it('defines all 17 sidebar menu items in exact order', () => {
    assert.deepEqual(
      ROLE_VISIBILITY_ROWS.map((row) => row.label),
      Object.keys(EXPECTED_VISIBILITY),
    );
  });

  it('matches every cell in the 17x9 visibility matrix', () => {
    for (const row of ROLE_VISIBILITY_ROWS) {
      const expectedVisibleRoles = new Set(EXPECTED_VISIBILITY[row.label]);
      for (const col of ROLE_MATRIX_COLUMNS) {
        assert.equal(
          row.visibility[col.id],
          expectedVisibleRoles.has(col.id),
          `Mismatch at row "${row.label}" for role "${col.label}"`,
        );
      }
    }
  });
});
