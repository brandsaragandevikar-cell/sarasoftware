import { z } from 'zod';

/**
 * Validation rules shared by the browser (React Hook Form) and the server (API route).
 * Never trust the browser: the server parses every submission with these same schemas.
 */

const clean = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Please keep this under ${max} characters`)
    .transform((v) => v.replace(/[<>]/g, '')); // strip angle brackets (no HTML/script injection)

export const indianMobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, ''))
  .refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit Indian mobile number');

const name = clean(80).pipe(z.string().min(2, 'Please enter your name'));
const optionalEmail = z
  .string()
  .trim()
  .max(120)
  .optional()
  .or(z.literal(''))
  .refine((v) => !v || z.email().safeParse(v).success, 'Enter a valid email address');

/** Hidden anti-bot fields added to every form. */
export const guardFields = {
  website: z.string().max(0).optional().or(z.literal('')), // honeypot: real users never fill it
  startedAt: z.number().int().positive(), // page-load timestamp for the time check
  idempotencyKey: z.string().min(8).max(64),
  turnstileToken: z.string().max(2048).optional(),
};

export const contactSchema = z.object({
  name,
  phone: indianMobile,
  email: optionalEmail,
  topic: clean(60).optional(),
  message: clean(1000).pipe(z.string().min(5, 'Please write a short message')),
});

export const productInquirySchema = z.object({
  name,
  phone: indianMobile,
  email: optionalEmail,
  productName: clean(160),
  productSku: clean(60).optional(),
  productUrl: z.string().trim().max(300).optional(),
  message: clean(1000).optional(),
});

export const appointmentSchema = z.object({
  name,
  phone: indianMobile,
  email: optionalEmail,
  branch: clean(120).pipe(z.string().min(1, 'Please choose a branch')),
  preferredDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a date')
    .refine((d) => d >= new Date().toISOString().slice(0, 10), 'Please choose today or a later date'),
  preferredTime: clean(20).pipe(z.string().min(1, 'Please choose a time')),
  purpose: clean(60).pipe(z.string().min(1, 'Please choose a purpose')),
  notes: clean(600).optional(),
});

export const customDesignSchema = z.object({
  name,
  phone: indianMobile,
  email: optionalEmail,
  jewelleryType: clean(60).pipe(z.string().min(1, 'Please choose the type of jewellery')),
  budget: clean(40).optional(),
  idea: clean(1200).pipe(z.string().min(10, 'Please describe your idea in a few words')),
});

export const callbackSchema = z.object({
  name,
  phone: indianMobile,
  preferredTime: clean(40).optional(),
});

export const newsletterSchema = z.object({
  email: z.string().trim().max(120).pipe(z.email('Enter a valid email address')),
});

export const formSchemas = {
  contact: contactSchema,
  'product-inquiry': productInquirySchema,
  appointment: appointmentSchema,
  'custom-design': customDesignSchema,
  callback: callbackSchema,
  newsletter: newsletterSchema,
} as const;

export type FormType = keyof typeof formSchemas;
export type FormValues<T extends FormType> = z.input<(typeof formSchemas)[T]>;

export const formTitles: Record<FormType, string> = {
  contact: 'Website inquiry',
  'product-inquiry': 'Product inquiry',
  appointment: 'Showroom appointment request',
  'custom-design': 'Custom jewellery request',
  callback: 'Callback request',
  newsletter: 'Newsletter subscription',
};
