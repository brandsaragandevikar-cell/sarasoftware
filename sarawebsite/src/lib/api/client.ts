import 'server-only';

/**
 * Single place that talks to the SARA backend. Base URL comes from environment variables:
 *   API_BASE_URL (server only, preferred) or NEXT_PUBLIC_API_URL (already set on Render),
 *   e.g. https://sara-backend-ajvk.onrender.com/api
 *
 * Every call fails soft: if the backend is down or slow, callers get `null` and pages show
 * an empty state instead of crashing (and builds work without a running backend).
 */

const DEFAULT_REVALIDATE_SECONDS = 300;
const TIMEOUT_MS = Number(process.env.API_TIMEOUT_MS || 8000);

export function apiBaseUrl(): string {
  const raw = process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
  return raw.replace(/\/+$/, '');
}

/** Backend origin, used to turn relative upload paths ("/uploads/x.jpg") into absolute URLs. */
export function backendOrigin(): string {
  return apiBaseUrl().replace(/\/api$/, '');
}

export function absoluteMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  return `${backendOrigin()}${url.startsWith('/') ? '' : '/'}${url}`;
}

type FetchOptions = {
  revalidate?: number;
  tags?: string[];
  query?: Record<string, string | number | undefined>;
};

export async function apiGet<T = unknown>(path: string, options: FetchOptions = {}): Promise<T | null> {
  const url = new URL(`${apiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }

  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...(process.env.API_SECRET_KEY ? { 'x-api-key': process.env.API_SECRET_KEY } : {}),
      },
      next: { revalidate: options.revalidate ?? DEFAULT_REVALIDATE_SECONDS, tags: options.tags },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Backend lists are returned either as an array or as { data: [...] }. */
export function asList(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  const data = (payload as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}
