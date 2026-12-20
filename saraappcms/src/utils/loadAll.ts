import { apiRequest } from './api';

const PART = 500;

/**
 * Loads a long list in parts. `onPart` gets all rows so far, so the first ones are on the screen at once.
 * A row that moves to the next part while loading (a new bill was made) is not shown twice.
 */
export async function loadAll<T extends { id: string }>(path: string, token: string, onPart: (rows: T[], total: number) => void, signal: AbortSignal): Promise<void> {
  const rows = new Map<string, T>();
  for (let offset = 0; ; offset += PART) {
    const part = await apiRequest<{ data?: T[]; total?: number }>(`${path}${path.includes('?') ? '&' : '?'}limit=${PART}&offset=${offset}`, token, { signal });
    const list = part.data ?? [];
    for (const row of list) rows.set(row.id, row);
    const last = list.length < PART;
    signal.throwIfAborted();
    onPart([...rows.values()], last ? rows.size : Math.max(part.total ?? 0, rows.size));
    if (last) return;
  }
}
