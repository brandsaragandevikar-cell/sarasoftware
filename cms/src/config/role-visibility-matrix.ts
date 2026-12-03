export type RoleHierarchyCode = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09';

export type RoleMatrixRoleId =
  | 'ADMIN'
  | 'PURCHASE_OPERATOR'
  | 'BARCODE_OPERATOR'
  | 'PRICE_MANAGER'
  | 'BRANCH_MANAGER'
  | 'SUPERVISOR'
  | 'PRODUCT_MANAGER'
  | 'CASHIER'
  | 'SALES_EXECUTIVE';

export interface RoleMatrixColumn {
  readonly id: RoleMatrixRoleId;
  readonly code: RoleHierarchyCode;
  readonly label: string;
  readonly isPrimary?: boolean;
}

export interface RoleVisibilityRow {
  readonly id: string;
  readonly label: string;
  readonly visibility: Readonly<Record<RoleMatrixRoleId, boolean>>;
}

export const ROLE_MATRIX_COLUMNS: readonly RoleMatrixColumn[] = [
  { id: 'ADMIN', code: '01', label: 'Admin', isPrimary: true },
  { id: 'PURCHASE_OPERATOR', code: '02', label: 'Purchase Operator' },
  { id: 'BARCODE_OPERATOR', code: '03', label: 'Barcode Operator' },
  { id: 'PRICE_MANAGER', code: '04', label: 'Price Manager' },
  { id: 'BRANCH_MANAGER', code: '05', label: 'Branch Manager' },
  { id: 'SUPERVISOR', code: '06', label: 'Supervisor' },
  { id: 'PRODUCT_MANAGER', code: '07', label: 'Product Manager' },
  { id: 'CASHIER', code: '08', label: 'Cashier' },
  { id: 'SALES_EXECUTIVE', code: '09', label: 'Sales Executive' },
];

export const ROLE_VISIBILITY_ROWS: readonly RoleVisibilityRow[] = [
  {
    id: 'dashboard-role-view',
    label: 'Dashboard & Role View',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: true,
      BARCODE_OPERATOR: true,
      PRICE_MANAGER: true,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: true,
      CASHIER: true,
      SALES_EXECUTIVE: true,
    },
  },
  {
    id: 'live-rates-view',
    label: 'Live Rates (View)',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: true,
      BRANCH_MANAGER: true,
      SUPERVISOR: false,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'categories',
    label: 'Categories',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: true,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'collections',
    label: 'Collections',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: true,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'recommendations',
    label: 'Recommendations',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: true,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'products',
    label: 'Products',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: true,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'jewellery-schemes',
    label: 'Jewellery Schemes',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'jewellery-bills',
    label: 'Jewellery Bills',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: true,
      SALES_EXECUTIVE: true,
    },
  },
  {
    id: 'purchase-inward',
    label: 'Purchase Inward',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: true,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'barcode-dept',
    label: 'Barcode Dept',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: true,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'selling-counter',
    label: 'Selling Counter',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: true,
      SALES_EXECUTIVE: true,
    },
  },
  {
    id: 'stock-and-trace',
    label: 'Stock & Trace',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: true,
      BARCODE_OPERATOR: true,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: true,
      SALES_EXECUTIVE: true,
    },
  },
  {
    id: 'suppliers-and-counters',
    label: 'Suppliers & Counters',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: true,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'customers-and-360',
    label: 'Customers & 360°',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'users-and-staff',
    label: 'Users & Staff',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: false,
      SUPERVISOR: false,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'branches',
    label: 'Branches',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: false,
      BARCODE_OPERATOR: false,
      PRICE_MANAGER: false,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: false,
      CASHIER: false,
      SALES_EXECUTIVE: false,
    },
  },
  {
    id: 'settings',
    label: 'Settings',
    visibility: {
      ADMIN: true,
      PURCHASE_OPERATOR: true,
      BARCODE_OPERATOR: true,
      PRICE_MANAGER: true,
      BRANCH_MANAGER: true,
      SUPERVISOR: true,
      PRODUCT_MANAGER: true,
      CASHIER: true,
      SALES_EXECUTIVE: true,
    },
  },
];

/**
 * Returns true when the signed-in CMS role can view the Role & Permission matrix from Settings.
 */
export function canViewSettingsRoleMatrix(role: string | undefined): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}
