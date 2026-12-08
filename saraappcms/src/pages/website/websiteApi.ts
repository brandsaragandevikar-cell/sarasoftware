import { API_BASE, BACKEND_ORIGIN } from '../../utils/api';

type Envelope<T> = { success?: boolean; data?: T; message?: string };

/** Calls /api/admin/website/* with the signed-in user's token and unwraps { data }. */
export async function websiteApi<T = unknown>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string>) };
  if (init.body && typeof init.body === 'string') headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_BASE}/admin/website${path}`, { ...init, headers });
  const json = (await res.json().catch(() => ({}))) as Envelope<T>;
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`);
  return (json.data ?? (json as unknown)) as T;
}

/** Uploads an image and returns its URL (e.g. /uploads/website/hero-ab12.webp). */
export async function uploadWebsiteImage(file: File, token: string): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}/admin/website/upload-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const json = (await res.json().catch(() => ({}))) as Envelope<{ url: string }>;
  if (!res.ok || !json.data?.url) throw new Error(json.message || 'Upload failed');
  return json.data.url;
}

/** Relative upload paths are served by the backend. */
export function previewUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Public website address used for "View on website" links. */
export const WEBSITE_ORIGIN = (import.meta.env.VITE_WEBSITE_URL || 'https://sara-website-nns2.onrender.com').replace(/\/+$/, '');

export const inputClass =
  'w-full bg-[#0a0a0a] border border-white/10 rounded-lg px-3 py-2 text-[14px] text-white placeholder:text-gray-600 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition';
