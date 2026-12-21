import type { TableFilter, TableSpec } from '../common/utils/table-query.util';

/**
 * The columns of the Jewellery Bills table in the CMS (saraappcms/src/pages/Invoices.tsx), by the id used there.
 * `sum` is the database column that is added up under the table.
 */
export const INVOICE_TABLE: TableSpec = {
  number: { kind: 'text', path: ['invoice_number'] },
  date: { kind: 'date', path: ['purchased_at'] },
  customer: { kind: 'text', path: ['customer', 'full_name'] },
  phone: { kind: 'text', path: ['customer', 'phone'] },
  // The CMS shows a branch as "Name (CODE)"
  branch: {
    kind: 'choice',
    path: ['branch', 'code'],
    where: (f: TableFilter) => {
      if (f.kind !== 'choice') return undefined;
      const codes = f.values.map((v) => /\(([^()]*)\)\s*$/.exec(v)?.[1] ?? v);
      return { branch: { code: { in: codes } } };
    },
  },
  items: {
    kind: 'text',
    path: ['items'],
    unsortable: true,
    where: (f: TableFilter) => {
      if (f.kind === 'text') return { items: { some: { item_name: { contains: f.text, mode: 'insensitive' } } } };
      if (f.kind === 'empty') return { items: { none: {} } };
      if (f.kind === 'filled') return { items: { some: {} } };
      return undefined;
    },
  },
  weight: { kind: 'number', path: ['total_gold_weight_gm'], sum: 'total_gold_weight_gm' },
  total: { kind: 'number', path: ['total_amount'], sum: 'total_amount' },
  paid: { kind: 'number', path: ['amount_paid'], sum: 'amount_paid' },
  balance: { kind: 'number', path: ['balance_due'], sum: 'balance_due' },
  gst: { kind: 'number', path: ['gst_amount'], sum: 'gst_amount' },
  discount: { kind: 'number', path: ['discount_amount'], sum: 'discount_amount' },
  sales_executive: { kind: 'text', path: ['sales_executive', 'name'], optional: true },
  cashier: { kind: 'text', path: ['cashier', 'name'], optional: true },
  status: { kind: 'choice', path: ['status'] },
};

/** One search word is looked for in the bill number, the customer and the item names. */
export const INVOICE_SEARCH = [
  (w: string) => ({ invoice_number: { contains: w, mode: 'insensitive' } }),
  (w: string) => ({ customer: { phone: { contains: w } } }),
  (w: string) => ({ customer: { full_name: { contains: w, mode: 'insensitive' } } }),
  (w: string) => ({ items: { some: { item_name: { contains: w, mode: 'insensitive' } } } }),
];

