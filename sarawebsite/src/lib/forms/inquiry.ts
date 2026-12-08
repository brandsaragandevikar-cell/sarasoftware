import { createHash } from 'node:crypto';

/** Maps a validated website form to the backend inquiry shape (CMS > Website > Inquiries). */

export type InquiryType = 'contact' | 'product-inquiry' | 'appointment' | 'custom-design' | 'callback';

export type InquiryPayload = {
  type: InquiryType;
  name?: string;
  phone?: string;
  email?: string;
  message?: string;
  branch_name?: string;
  product_name?: string;
  product_sku?: string;
  source_page?: string;
  details?: Record<string, string>;
  ip_hash?: string;
};

/** Fields with their own column; everything else the form sent goes into `details`. */
const MAIN_FIELDS = new Set(['name', 'phone', 'email', 'branch', 'productName', 'productSku', 'productUrl']);
const MESSAGE_FIELDS = ['message', 'idea'] as const;

const text = (v: unknown, max: number) => {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  return s ? s.slice(0, max) : undefined;
};

/** Path only (e.g. /product/gold-ring), never a full URL from the browser. */
function pathOf(value: unknown): string | undefined {
  const s = text(value, 300);
  if (!s) return undefined;
  try {
    const u = new URL(s, 'https://example.invalid');
    return u.pathname.slice(0, 300);
  } catch {
    return undefined;
  }
}

/** One-way hash of the visitor IP (with a secret salt) for spam checks; the IP itself is not stored. */
export function hashIp(ip: string): string | undefined {
  if (!ip || ip === 'unknown') return undefined;
  const salt = process.env.WEBSITE_API_KEY || process.env.REVALIDATE_SECRET || 'sara-website';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

export function buildInquiry(
  type: InquiryType,
  data: Record<string, unknown>,
  meta: { ip?: string; sourcePage?: string } = {},
): InquiryPayload {
  const messageKey = MESSAGE_FIELDS.find((k) => text(data[k], 2000));
  const details: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (MAIN_FIELDS.has(key) || key === messageKey) continue;
    const v = text(value, 500);
    if (v) details[key] = v;
  }
  const payload: InquiryPayload = {
    type,
    name: text(data.name, 80),
    phone: text(data.phone, 10),
    email: text(data.email, 120)?.toLowerCase(),
    message: messageKey ? text(data[messageKey], 2000) : undefined,
    branch_name: text(data.branch, 120),
    product_name: text(data.productName, 160),
    product_sku: text(data.productSku, 60),
    source_page: pathOf(data.productUrl) ?? pathOf(meta.sourcePage),
    ...(Object.keys(details).length ? { details } : {}),
    ip_hash: meta.ip ? hashIp(meta.ip) : undefined,
  };
  // Drop empty keys so the backend validation only sees real values.
  return Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined)) as InquiryPayload;
}
