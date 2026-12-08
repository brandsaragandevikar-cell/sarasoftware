import { NextResponse } from 'next/server';
import { z } from 'zod';
import { formSchemas, formTitles, guardFields, type FormType } from '@/lib/validations/forms';
import { clientIp, rateLimit, rateLimitAll } from '@/lib/security/rateLimit';
import { MAX_FORM_AGE_MS, MIN_FILL_MS, verifyTurnstile } from '@/lib/security/turnstile';
import { claimOnce, fingerprint } from '@/lib/security/idempotency';
import { getWebsiteContent } from '@/lib/api/website';
import { buildInquiry, saveInquiry } from '@/lib/api/inquiries';
import { whatsappLink } from '@/lib/utils/format';

/**
 * One endpoint for every public form (contact, product inquiry, appointment, custom design,
 * callback).
 *
 * Delivery: after all checks pass, the submission is saved in the backend (CMS > Website >
 * Inquiries) and the customer is also offered a ready WhatsApp message to the store number.
 * If FORM_WEBHOOK_URL is set, the submission is additionally POSTed there as JSON.
 */

export const runtime = 'nodejs';

const envelope = z.object({
  type: z.enum(Object.keys(formSchemas) as [FormType, ...FormType[]]),
  values: z.record(z.string(), z.unknown()),
  ...guardFields,
});

const LABELS: Record<string, string> = {
  name: 'Name',
  phone: 'Phone',
  email: 'Email',
  topic: 'Topic',
  message: 'Message',
  productName: 'Product',
  productSku: 'SKU',
  productUrl: 'Link',
  branch: 'Branch',
  preferredDate: 'Preferred date',
  preferredTime: 'Preferred time',
  purpose: 'Purpose',
  notes: 'Notes',
  jewelleryType: 'Jewellery type',
  budget: 'Budget',
  idea: 'Idea',
};

function buildMessage(type: FormType, values: Record<string, unknown>): string {
  const lines = [`*${formTitles[type]}* (website)`];
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue;
    lines.push(`${LABELS[key] ?? key}: ${String(value)}`);
  }
  return lines.join('\n');
}

function error(status: number, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, message, ...extra }, { status });
}

export async function POST(request: Request) {
  const ip = clientIp(request.headers);

  // 1. Flood protection on the endpoint itself.
  const flood = await rateLimit('api', `forms:${ip}`);
  if (!flood.success) {
    return error(429, 'Too many requests. Please wait a moment and try again.', {
      retryAfterSeconds: flood.retryAfterSeconds,
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, 'Invalid request.');
  }

  const parsed = envelope.safeParse(body);
  if (!parsed.success) {
    // A filled honeypot also lands here (website must be empty): answer like a success so bots learn nothing.
    const honeypotFilled =
      typeof (body as { website?: unknown })?.website === 'string' && (body as { website: string }).website.length > 0;
    if (honeypotFilled) return NextResponse.json({ ok: true, message: 'Thank you!' });
    return error(400, 'Please check the form and try again.');
  }
  const { type, values, startedAt, idempotencyKey, turnstileToken } = parsed.data;

  // 2. Time check: real people take a few seconds to fill a form.
  const elapsed = Date.now() - startedAt;
  if (elapsed < MIN_FILL_MS) return NextResponse.json({ ok: true, message: 'Thank you!' });
  if (elapsed > MAX_FORM_AGE_MS) return error(400, 'This form has expired. Please refresh the page and try again.');

  // 3. Bot check (active once Turnstile keys are configured).
  if (!(await verifyTurnstile(turnstileToken, ip))) {
    return error(403, 'We could not verify that you are human. Please refresh and try again.');
  }

  // 4. Server-side validation with the same schema the browser uses.
  const schema = formSchemas[type] as z.ZodType<Record<string, unknown>>;
  const result = schema.safeParse(values);
  if (!result.success) {
    return error(422, 'Please correct the highlighted fields.', { fieldErrors: z.flattenError(result.error).fieldErrors });
  }
  const data = result.data as Record<string, unknown>;

  // 5. Duplicate protection: same submission key, or the same person sending the same content.
  if (!(await claimOnce(`key:${idempotencyKey}`))) {
    return error(409, 'We already received this request. Thank you!', { duplicate: true });
  }
  const contactId = String(data.phone ?? data.email ?? '');
  const content = Object.keys(data)
    .filter((k) => k !== 'name' && k !== 'email')
    .sort()
    .map((k) => `${k}=${String(data[k] ?? '')}`);
  const contentId = fingerprint([type, contactId, ...content]);
  if (!(await claimOnce(`content:${contentId}`))) {
    return error(409, 'We already received this request. Our team will contact you soon.', { duplicate: true });
  }

  // 6. Repeated-submission limit per IP and per phone/email (3 per 10 minutes).
  const limited = await rateLimitAll('form', [`ip:${ip}`, contactId ? `contact:${contactId.toLowerCase()}` : '']);
  if (!limited.success) {
    return error(429, 'You have sent several requests recently. Please try again a little later.', {
      retryAfterSeconds: limited.retryAfterSeconds,
    });
  }

  const message = buildMessage(type, data);
  const [stored, websiteContent] = await Promise.all([
    saveInquiry(buildInquiry(type, data, { ip, sourcePage: request.headers.get('referer') ?? undefined })),
    getWebsiteContent(),
  ]);

  if (process.env.FORM_WEBHOOK_URL) {
    try {
      await fetch(process.env.FORM_WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.FORM_WEBHOOK_SECRET ? { 'x-webhook-secret': process.env.FORM_WEBHOOK_SECRET } : {}),
        },
        body: JSON.stringify({ type, data, submittedAt: new Date().toISOString(), source: 'website' }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Best-effort: the inquiry is already saved in the CMS and offered on WhatsApp.
    }
  }

  return NextResponse.json({
    ok: true,
    saved: stored.saved,
    message: stored.saved
      ? 'Thank you! We have received your request and our team will contact you soon. For a faster reply, you can also send it on WhatsApp.'
      : 'Thank you! Tap “Send on WhatsApp” to share your request with our team.',
    whatsappUrl: whatsappLink(websiteContent.contact.whatsapp, message),
  });
}
