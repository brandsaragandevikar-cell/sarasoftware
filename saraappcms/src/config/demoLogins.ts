import type { CmsRole } from './rolePermissions';

/** Logins of the test staff in the backend's prisma/seed.ts. A live build contains them only while VITE_DEMO_LOGINS is "on". */
export const DEMO_LOGINS: Record<Exclude<CmsRole, 'VIEWER'>, { identifier: string; secret: string }> = {
  SUPER_ADMIN: { identifier: 'admin@sara.com', secret: 'admin123' },
  ADMIN: { identifier: 'opsadmin@sara.com', secret: 'admin123' },
  SUPERVISOR: { identifier: 'supervisor@sara.com', secret: 'admin123' },
  PURCHASE_OPERATOR: { identifier: 'purchase@sara.com', secret: 'admin123' },
  BARCODE_OPERATOR: { identifier: 'barcode@sara.com', secret: 'admin123' },
  SALES_EXECUTIVE: { identifier: 'sales@sara.com', secret: 'admin123' },
  CASHIER: { identifier: 'cashier@sara.com', secret: 'admin123' },
  MANAGER: { identifier: 'manager@sara.com', secret: 'admin123' },
  PRODUCT_MANAGER: { identifier: 'products@sara.com', secret: 'admin123' },
  PRICE_MANAGER: { identifier: 'pricing@sara.com', secret: 'admin123' },
};
