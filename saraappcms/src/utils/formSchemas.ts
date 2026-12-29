import { z } from 'zod';

/** Rules of the CMS forms. They ask for no more than the server does, so nothing that can be saved is refused here. */
const needed = (what: string) => z.string().min(1, `Please fill in the ${what}`);
const capitals = (text: string) => text.toUpperCase();

/** The number in a text box; an empty box is not 0 */
const numberFrom = (min: number, problem: string) =>
  z
    .string()
    .transform((text) => (text.trim() === '' ? Number.NaN : Number(text)))
    .pipe(z.number(problem).min(min, problem));

export const collectionSchema = z.object({
  name: needed('name'),
  description: z.string(),
  image_url: z.string(),
});

export const supplierSchema = z.object({
  code: needed('code').transform(capitals),
  name: needed('name'),
  contact_person: z.string(),
  phone: z.string(),
  gstin: z.string().transform(capitals),
  city: z.string(),
});

export const counterSchema = z.object({
  branch_id: needed('branch'),
  code: needed('code').transform(capitals),
  name: needed('name'),
});

export const departmentSchema = z.object({
  branch_id: needed('branch'),
  type: z.string(),
  code: needed('code').transform(capitals),
  name: needed('name'),
});

export const PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'] as const;

export const balancePaymentSchema = (balanceDue: number) =>
  z.object({
    amount: numberFrom(1, 'Enter a valid positive amount').refine((n) => n <= balanceDue, `The balance is ₹${balanceDue.toLocaleString('en-IN')}`),
    payment_mode: z.enum(PAYMENT_MODES),
  });

export const weightSchema = z.object({
  net: numberFrom(0, 'Enter a weight of 0 or more'),
  gross: numberFrom(0, 'Enter a weight of 0 or more'),
  reason: z.string().trim().min(1, 'Please write a reason'),
});

/** Part of a web address: small letters, numbers and dashes. Empty: the server makes it from the name or title. */
export const webAddress = z.string().regex(/^(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/, 'Only small letters a-z, numbers and dashes, for example gold-care-tips');

export const blogCategorySchema = z.object({
  name: needed('name').max(100, 'Not more than 100 letters'),
  slug: webAddress.max(120, 'Not more than 120 letters'),
  description: z.string().max(500, 'Not more than 500 letters'),
  sort_order: numberFrom(0, 'Enter a number of 0 or more').pipe(z.int('Enter a whole number')),
});
