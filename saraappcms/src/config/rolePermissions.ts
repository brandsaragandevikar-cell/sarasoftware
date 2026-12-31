export type CmsRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'SUPERVISOR'
  | 'MANAGER'
  | 'PURCHASE_OPERATOR'
  | 'BARCODE_OPERATOR'
  | 'SALES_EXECUTIVE'
  | 'CASHIER'
  | 'PRODUCT_MANAGER'
  | 'PRICE_MANAGER'
  | 'VIEWER';

export interface RolePermissionSpec {
  role: CmsRole;
  label: string;
  shortLabel: string;
  badgeClass: string;
  scopeSummary: string;
  canViewRates: boolean;
  canEditRates: boolean;
  /** Approves rate changes and pricing rules asked for by someone else */
  canApprovePricing: boolean;
  canViewCatalog: boolean;
  canViewSchemes: boolean;
  canEditSchemeConfig: boolean;
  canViewBilling: boolean;
  canManageUsers: boolean;
  canManageAdmins: boolean;
  canViewCustomers360: boolean;
  canViewBranches: boolean;
  canEditBranches: boolean;
  canViewPurchase: boolean;
  canViewBarcodeDept: boolean;
  canViewSellingCounter: boolean;
  canViewStockLedger: boolean;
  canManageMasters: boolean;
  canEditBillingConfig: boolean;
  canActAsSupervisor: boolean;
  allowedCapabilities: string[];
  restrictedCapabilities: string[];
}

export const ROLE_PERMISSION_LIST: RolePermissionSpec[] = [
  {
    role: 'SUPER_ADMIN',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    badgeClass: 'bg-warning-500/15 text-warning-300 border-warning-500/30',
    scopeSummary: 'Global Access • All Showroom Branches, Lifecycle & Master Controls',
    canViewRates: true,
    canEditRates: true,
    canApprovePricing: true,
    canViewCatalog: true,
    canViewSchemes: true,
    canEditSchemeConfig: true,
    canViewBilling: true,
    canManageUsers: true,
    canManageAdmins: true,
    canViewCustomers360: true,
    canViewBranches: true,
    canEditBranches: true,
    canViewPurchase: true,
    canViewBarcodeDept: true,
    canViewSellingCounter: true,
    canViewStockLedger: true,
    canManageMasters: true,
    canEditBillingConfig: true,
    canActAsSupervisor: true,
    allowedCapabilities: [
      'Manage Branches, Departments, Counters, Suppliers, Series & Billing Configuration',
      'Oversee Purchase Inward, Barcode Dept, Branch Counter & Cashier Invoices',
      'Create & manage Admin, Supervisor, Purchase/Barcode Ops, Manager, Sales, Cashier accounts',
      'Update Live Bullion Rates & Gold SIP Scheme Bonus/Rule Config',
    ],
    restrictedCapabilities: [],
  },
  {
    role: 'ADMIN',
    label: 'Admin',
    shortLabel: 'Admin',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    scopeSummary: 'Operations Admin • Branches, Lifecycle Operations & Masters',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: true,
    canViewCatalog: true,
    canViewSchemes: true,
    canEditSchemeConfig: false,
    canViewBilling: true,
    canManageUsers: true,
    canManageAdmins: false,
    canViewCustomers360: true,
    canViewBranches: true,
    canEditBranches: true,
    canViewPurchase: true,
    canViewBarcodeDept: true,
    canViewSellingCounter: true,
    canViewStockLedger: true,
    canManageMasters: true,
    canEditBillingConfig: true,
    canActAsSupervisor: true,
    allowedCapabilities: [
      'Manage Showroom Branches, Departments, Counters, Suppliers & Staff',
      'Access Purchase Inward, Barcode Dept, Branch Selling Counter & Billing',
      'Approve discrepancy resolutions, weight corrections & invoice reversals',
      'View Cross-Branch 360° Customer Buying History, Bills & Stock Ledger',
    ],
    restrictedCapabilities: [
      'Cannot create, edit, or deactivate Super Admin / Admin accounts',
      'Cannot edit Live Bullion Rates or Gold SIP Bonus Config',
    ],
  },
  {
    role: 'SUPERVISOR',
    label: 'Supervisor',
    shortLabel: 'Supervisor',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    scopeSummary: 'Audit & Control • Weight Corrections, Discrepancies & Invoice Reversals',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: true,
    canEditSchemeConfig: false,
    canViewBilling: true,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: true,
    canEditBranches: false,
    canViewPurchase: true,
    canViewBarcodeDept: true,
    canViewSellingCounter: true,
    canViewStockLedger: true,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: true,
    allowedCapabilities: [
      'Audit weight corrections & unblock Barcode Dept discrepancy holds',
      'Resolve Branch Selling Counter Missing/Damaged/Weight Mismatch holds',
      'Authorize Invoice Reversals, Sale Returns & physical restocking inspection',
      'Inspect complete Stock Ledger & Barcode movement history',
    ],
    restrictedCapabilities: [
      'Cannot modify Bullion Rates, Catalog, Users, or Billing Configuration',
    ],
  },
  {
    role: 'PURCHASE_OPERATOR',
    label: 'Purchase Operator',
    shortLabel: 'Purchase Op',
    badgeClass: 'bg-warning-500/15 text-warning-200 border-warning-500/30',
    scopeSummary: 'MAIN Purchase Dept • Purchase Inwards, Suppliers & Piece Intake',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: false,
    canEditSchemeConfig: false,
    canViewBilling: false,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: false,
    canEditBranches: false,
    canViewPurchase: true,
    canViewBarcodeDept: false,
    canViewSellingCounter: false,
    canViewStockLedger: true,
    canManageMasters: true,
    canEditBillingConfig: false,
    canActAsSupervisor: false,
    allowedCapabilities: [
      'Create & Post Purchase Inward Vouchers under MAIN Gold Section',
      'Manage Suppliers and monitor Barcode Dept piece acceptance progress',
      'View purchase cost, MAIN Purchase stock ledger & Live Bullion Rates (read-only)',
    ],
    restrictedCapabilities: [
      'Cannot modify Bullion Rates or access Barcode Tagging/Outward, Branch Counters, or Cashier Billing',
    ],
  },
  {
    role: 'BARCODE_OPERATOR',
    label: 'Barcode Operator',
    shortLabel: 'Barcode Op',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    scopeSummary: 'MAIN Barcode Dept • Inward Receipt, Tagging, Reprint & Dispatch',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: false,
    canEditSchemeConfig: false,
    canViewBilling: false,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: false,
    canEditBranches: false,
    canViewPurchase: false,
    canViewBarcodeDept: true,
    canViewSellingCounter: false,
    canViewStockLedger: true,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: false,
    allowedCapabilities: [
      'Receive pieces from Posted Purchase Inwards into MAIN Barcode location',
      'Verify physical weight, generate unique barcodes, print/reprint labels',
      'Dispatch verified pieces via Barcode Outward & view Live Bullion Rates (read-only)',
    ],
    restrictedCapabilities: [
      'Purchase cost values are hidden; cannot override weight mismatch holds without Supervisor',
      'Cannot modify Bullion Rates or access Branch Counter billing or User Management',
    ],
  },
  {
    role: 'SALES_EXECUTIVE',
    label: 'Sales Executive',
    shortLabel: 'Sales Exec',
    badgeClass: 'bg-info-500/15 text-info-300 border-info-500/30',
    scopeSummary: 'Assigned Branch & Counter • Counter Inward, Handover & Customer Lookup',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: false,
    canEditSchemeConfig: false,
    canViewBilling: true,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: false,
    canEditBranches: false,
    canViewPurchase: false,
    canViewBarcodeDept: false,
    canViewSellingCounter: true,
    canViewStockLedger: true,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: false,
    allowedCapabilities: [
      'Receive & scan MAIN Barcode Outward pieces into Selling Counter Inward',
      'Hand over Available pieces to Cashier via Selling Counter Outward',
      'Confirm physical return handovers, look up patrons & view Live Bullion Rates (read-only)',
    ],
    restrictedCapabilities: [
      'Cannot modify Bullion Rates, view unassigned branches, or view Purchase Cost',
      'Cannot finalize Cashier invoices or resolve supervisor holds',
    ],
  },
  {
    role: 'CASHIER',
    label: 'Cashier',
    shortLabel: 'Cashier',
    badgeClass: 'bg-success-500/15 text-success-300 border-success-500/30',
    scopeSummary: 'Assigned Showroom • Billing Queue, Invoice Finalization, Print & WhatsApp',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: false,
    canEditSchemeConfig: false,
    canViewBilling: true,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: false,
    canEditBranches: false,
    canViewPurchase: false,
    canViewBarcodeDept: false,
    canViewSellingCounter: true,
    canViewStockLedger: true,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: false,
    allowedCapabilities: [
      'Open Selling Counter Outward billing queue & finalize Jewellery Invoices',
      'Print / Reprint invoice PDFs, send on WhatsApp & view Live Bullion Rates (read-only)',
      'Initiate return handover when customer cancels purchase',
    ],
    restrictedCapabilities: [
      'Cannot modify Bullion Rates or access other branches, Purchase Cost, Barcode Dept, or User Management',
    ],
  },
  {
    role: 'MANAGER',
    label: 'Branch Manager',
    shortLabel: 'Branch Mgr',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    scopeSummary: 'Assigned Showroom(s) • Schemes, Counters, Billing, Rates & Discrepancies',
    canViewRates: true,
    canEditRates: true,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: true,
    canEditSchemeConfig: false,
    canViewBilling: true,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: true,
    canEditBranches: false,
    canViewPurchase: true,
    canViewBarcodeDept: true,
    canViewSellingCounter: true,
    canViewStockLedger: true,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: true,
    allowedCapabilities: [
      'View & update Live Gold (24K/22K/18K), Silver, Platinum & Diamond rates',
      'Approve weight corrections, counter discrepancies & invoice reversals in assigned branches',
      'View Jewellery Scheme reports, Billing Queue, Invoices & Stock Ledger',
      'View assigned Branch Staff Roster & Transfer History',
    ],
    restrictedCapabilities: [
      'Cannot create/deactivate Branches, Admins, or Staff',
      'Cannot access unassigned branches, Catalog, or Customers 360°',
    ],
  },
  {
    role: 'PRODUCT_MANAGER',
    label: 'Product Manager',
    shortLabel: 'Product Mgr',
    badgeClass: 'bg-info-500/15 text-info-300 border-info-500/30',
    scopeSummary: 'Catalog & Rate View • Categories, Collections, Products & Import',
    canViewRates: true,
    canEditRates: false,
    canApprovePricing: false,
    canViewCatalog: true,
    canViewSchemes: false,
    canEditSchemeConfig: false,
    canViewBilling: false,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: false,
    canEditBranches: false,
    canViewPurchase: false,
    canViewBarcodeDept: false,
    canViewSellingCounter: false,
    canViewStockLedger: false,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: false,
    allowedCapabilities: [
      'Create, edit & manage Categories, Collections, Recommendations & Products',
      'Upload Bulk CSV/Excel Product Imports & assign branch availability',
      'View Live Bullion & Diamond Rates (read-only)',
    ],
    restrictedCapabilities: [
      'Cannot modify Bullion Rates, Purchase/Barcode/Counter, Billing, Users, or Customers',
    ],
  },
  {
    role: 'PRICE_MANAGER',
    label: 'Price Manager',
    shortLabel: 'Price Mgr',
    badgeClass: 'bg-warning-500/15 text-warning-300 border-warning-500/30',
    scopeSummary: 'Bullion Desk Only • Live Metal & Diamond Rates',
    canViewRates: true,
    canEditRates: true,
    canApprovePricing: false,
    canViewCatalog: false,
    canViewSchemes: false,
    canEditSchemeConfig: false,
    canViewBilling: false,
    canManageUsers: false,
    canManageAdmins: false,
    canViewCustomers360: false,
    canViewBranches: false,
    canEditBranches: false,
    canViewPurchase: false,
    canViewBarcodeDept: false,
    canViewSellingCounter: false,
    canViewStockLedger: false,
    canManageMasters: false,
    canEditBillingConfig: false,
    canActAsSupervisor: false,
    allowedCapabilities: [
      'View & update Live Gold (24K/22K/18K), Silver, Platinum & Diamond rates',
    ],
    restrictedCapabilities: [
      'Cannot access Catalog, Lifecycle Vouchers, Billing, Branches, Users, or Customers',
    ],
  },
];

const FALLBACK_VIEWER_SPEC: RolePermissionSpec = {
  role: 'VIEWER',
  label: 'Viewer',
  shortLabel: 'Viewer',
  badgeClass: 'bg-fg/10 text-ink-300 border-fg/20',
  scopeSummary: 'Read-only overview',
  canViewRates: false,
  canEditRates: false,
  canApprovePricing: false,
  canViewCatalog: false,
  canViewSchemes: false,
  canEditSchemeConfig: false,
  canViewBilling: false,
  canManageUsers: false,
  canManageAdmins: false,
  canViewCustomers360: false,
  canViewBranches: false,
  canEditBranches: false,
  canViewPurchase: false,
  canViewBarcodeDept: false,
  canViewSellingCounter: false,
  canViewStockLedger: false,
  canManageMasters: false,
  canEditBillingConfig: false,
  canActAsSupervisor: false,
  allowedCapabilities: ['Read-only overview'],
  restrictedCapabilities: ['All write and management modules'],
};

export function getRolePermissionSpec(role: string | undefined): RolePermissionSpec {
  const found = ROLE_PERMISSION_LIST.find((item) => item.role === role);
  return found || FALLBACK_VIEWER_SPEC;
}

/** They see the sales figures on the Dashboard. The server checks the same (saraappbackend/src/dashboard). */
export const BUSINESS_ROLES: string[] = ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER'];

/** They may make a new bill themselves; a Sales Executive only from the selling counter. */
export const NEW_BILL_ROLES: string[] = ['SUPER_ADMIN', 'ADMIN', 'SUPERVISOR', 'MANAGER', 'CASHIER'];

/** Who may open the Customers page and add customers there */
export const canOpenCustomers = (user: { role: string; specialPermissions?: string[] } | null): boolean =>
  ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER'].includes(user?.role ?? '') ||
  (user?.role === 'SALES_EXECUTIVE' && Boolean(user.specialPermissions?.includes('SPECIAL_DAY_BILLING')));
