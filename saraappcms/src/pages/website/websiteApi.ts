import { useAuthStore } from '../../store/authStore';
import { withLogin } from '../../store/loginStore';
import { API_BASE, BACKEND_ORIGIN } from '../../utils/api';

type Envelope<T> = { success?: boolean; data?: T; message?: string };

/** Sends a request to /api/admin/website/*. When the login has ended, it asks for the password and sends it once more. */
async function send<T>(path: string, token: string, init: RequestInit): Promise<Envelope<T>> {
  const res = await withLogin(
    token,
    (current) => fetch(`${API_BASE}/admin/website${path}`, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${current}` } }),
    () => useAuthStore.getState().token,
  );
  const json = (await res.json().catch(() => ({}))) as Envelope<T>;
  if (res.status === 401) throw new Error('Your login has ended. Please sign in again.');
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`);
  return json;
}

/** Calls /api/admin/website/* with the signed-in user's token and unwraps { data }. */
export async function websiteApi<T = unknown>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers = { ...(init.headers as Record<string, string>) };
  if (init.body && typeof init.body === 'string') headers['Content-Type'] = 'application/json';
  const json = await send<T>(path, token, { ...init, headers });
  return (json.data ?? (json as unknown)) as T;
}

/** Says why a file cannot be uploaded as a photo; null when it can */
export function photoProblem(file: File): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Please choose a JPG, PNG or WebP image';
  return file.size > 8 * 1024 * 1024 ? 'Image must be smaller than 8 MB' : null;
}

export interface UploadedPhoto {
  /** e.g. /uploads/website/hero-ab12.webp */
  url: string;
  width?: number;
  height?: number;
}

/** Uploads an image to the website's own photos. */
export async function uploadWebsiteImage(file: File, token: string): Promise<UploadedPhoto> {
  const form = new FormData();
  form.append('file', file);
  const json = await send<UploadedPhoto>('/upload-image', token, { method: 'POST', body: form });
  if (!json.data?.url) throw new Error(json.message || 'Upload failed');
  return json.data;
}

/** Relative upload paths are served by the backend. */
export function previewUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Public website address used for "View on website" links. */
export const WEBSITE_ORIGIN = (import.meta.env.VITE_WEBSITE_URL || 'https://sara-website-nns2.onrender.com').replace(/\/+$/, '');

export const inputClass =
  'w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-[14px] text-heading placeholder:text-ink-600 focus:border-info-500 focus:ring-1 focus:ring-info-500 outline-none transition';
