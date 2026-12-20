import { useState } from 'react';
import { API_BASE } from '../../utils/api';
import { useAuthStore } from '../../store/authStore';

export const linkButton = 'inline-flex items-center gap-2 text-sm text-info-400 hover:text-info-300 bg-info-500/10 px-4 py-2 rounded-lg border border-info-500/20 transition disabled:opacity-50';

/** An answer of the server that is not OK, with its status and code */
export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Calls to /admin/products/import, with one busy state and one error for the screen. */
export function useImportApi<Step extends string>() {
  const token = useAuthStore((s) => s.token);
  const [busy, setBusy] = useState<Step | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${API_BASE}/admin/products/import${path}`, {
      ...init,
      headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` },
    }).catch(() => {
      throw new Error('The server could not be reached. If you changed the file after choosing it, choose it again.');
    });
    if (!response.ok) {
      const json = await response.json().catch(() => null);
      throw new ApiError(json?.message || `Request failed (${response.status})`, response.status, json?.code);
    }
    return response;
  };

  const sendFile = async <T>(path: string, file: File, fields: Record<string, string>): Promise<T> => {
    const form = new FormData();
    form.append('file', file);
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    const json = await (await request(path, { method: 'POST', body: form })).json();
    return (json.data ?? json) as T;
  };

  const download = async (path: string, filename: string) => {
    const url = URL.createObjectURL(await (await request(path)).blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const run = async (step: Step, work: () => Promise<void>) => {
    setBusy(step);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setBusy(null);
    }
  };

  return { busy, error, setError, request, sendFile, download, run };
}
