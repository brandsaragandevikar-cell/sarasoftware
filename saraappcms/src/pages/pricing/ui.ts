export const INPUT = 'w-full bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-heading text-[14px]';
export const LABEL = 'block text-[13px] text-ink-400 mb-1';
export const CARD = 'bg-surface border border-fg/10 rounded-xl p-5';
export const PRIMARY = 'px-4 py-2 rounded-lg bg-info-600 hover:bg-info-700 text-on-color text-[14px] font-semibold disabled:opacity-50';
export const SECONDARY = 'px-4 py-2 rounded-lg bg-fg/10 hover:bg-fg/15 text-ink-200 text-[14px] disabled:opacity-50';
export const rupees = (value: number | null | undefined) => (value === null || value === undefined ? '-' : `₹${value.toLocaleString('en-IN')}`);
export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'The request failed');
