import type { TableFilter, TableSpec } from '../common/utils/table-query.util';

/** How the CMS names where a customer registered (saraappcms/src/pages/Customers.tsx, SOURCE_LABELS) */
const SOURCE_BY_LABEL: Record<string, string> = {
  'Mobile App Self': 'SELF_APP',
  'Store Staff Created': 'STAFF_ASSISTED',
  'Admin Created': 'ADMIN_PANEL',
};

const NO_BRANCH = { preferred_branch_id: null, invoices: { none: { status: { not: 'CANCELLED' } } }, schemes: { none: {} } };

/** The columns of the Customers table of the CMS, by the id used there. These are the customer's own details. */
export const CUSTOMER_TABLE: TableSpec = {
  name: { kind: 'text', path: ['full_name'], optional: true },
  phone: { kind: 'text', path: ['phone'] },
  email: { kind: 'text', path: ['email'], optional: true },
  city: { kind: 'text', path: ['city'], optional: true },
  pan: { kind: 'text', path: ['pan_number'], optional: true },
  gstin: { kind: 'text', path: ['gst_number'], optional: true },
  source: {
    kind: 'choice',
    path: ['registration_source'],
    where: (f: TableFilter) => {
      if (f.kind !== 'choice') return undefined;
      return { registration_source: { in: f.values.map((v) => SOURCE_BY_LABEL[v] ?? v) } };
    },
  },
  created: { kind: 'date', path: ['created_at'] },
  // A customer belongs to the branch they prefer, bought in or joined a Gold SIP in
  branches: {
    kind: 'choice',
    path: ['preferred_branch', 'code'],
    unsortable: true,
    where: (f: TableFilter) => {
      if (f.kind === 'choice') {
        const code = { code: { in: f.values } };
        return {
          OR: [
            { preferred_branch: code },
            { invoices: { some: { status: { not: 'CANCELLED' }, branch: code } } },
            { schemes: { some: { branch: code } } },
          ],
        };
      }
      if (f.kind === 'empty') return NO_BRANCH;
      if (f.kind === 'filled') return { NOT: NO_BRANCH };
      return undefined;
    },
  },
};

/**
 * Columns that are added up from the bills and Gold SIP of each customer.
 * They are worked out by the database (customer-stats.ts), not by `where`.
 */
export const CUSTOMER_STATS = ['bills', 'spent', 'gold', 'schemes', 'scheme_paid'] as const;
export type CustomerStat = (typeof CUSTOMER_STATS)[number];
export const isStat = (id: string): id is CustomerStat => (CUSTOMER_STATS as readonly string[]).includes(id);

/** The filter parser must know these ids too; the number is all that is filtered here */
export const CUSTOMER_TABLE_WITH_STATS: TableSpec = {
  ...CUSTOMER_TABLE,
  ...Object.fromEntries(CUSTOMER_STATS.map((id) => [id, { kind: 'number' as const, path: [id] }])),
};

/** One search word is looked for in these details of the customer */
export const CUSTOMER_SEARCH = [
  (w: string) => ({ phone: { contains: w } }),
  (w: string) => ({ full_name: { contains: w, mode: 'insensitive' } }),
  (w: string) => ({ email: { contains: w, mode: 'insensitive' } }),
  (w: string) => ({ city: { contains: w, mode: 'insensitive' } }),
  (w: string) => ({ pan_number: { contains: w, mode: 'insensitive' } }),
  (w: string) => ({ gst_number: { contains: w, mode: 'insensitive' } }),
];
