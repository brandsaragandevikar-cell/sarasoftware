/**
 * Saves website form submissions in the backend (CMS > Website > Inquiries).
 * Called server-to-server from /api/forms with the shared key WEBSITE_API_KEY, so the
 * backend endpoint is not open to direct posting from browsers.
 */

import { apiBaseUrl } from './client';
import type { InquiryPayload } from '@/lib/forms/inquiry';

export { buildInquiry } from '@/lib/forms/inquiry';

export type SaveResult = { saved: boolean; duplicate?: boolean; limited?: boolean };

export async function saveInquiry(payload: InquiryPayload): Promise<SaveResult> {
  const key = process.env.WEBSITE_API_KEY;
  try {
    const res = await fetch(`${apiBaseUrl()}/website/inquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(key ? { 'x-website-key': key } : {}) },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) return { saved: false, limited: true };
    if (!res.ok) return { saved: false };
    const json = (await res.json().catch(() => null)) as { data?: { duplicate?: boolean } } | null;
    return { saved: true, duplicate: json?.data?.duplicate === true };
  } catch {
    return { saved: false };
  }
}
