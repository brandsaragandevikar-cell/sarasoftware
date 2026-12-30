export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Anchor for a section, so the "On this page" links can jump to it. The number keeps repeated headings apart. */
export const sectionId = (heading: string, index: number) => `${slugify(heading) || 'section'}-${index}`;

export function titleCase(value?: string | null): string | undefined {
  if (!value) return undefined;
  return value.toLowerCase().replace(/(^|\s|-)\S/g, (c) => c.toUpperCase());
}

export function formatWeight(grams?: number): string | undefined {
  if (grams === undefined || grams === null || !Number.isFinite(grams) || grams <= 0) return undefined;
  return `${grams.toLocaleString('en-IN', { maximumFractionDigits: 3 })} g`;
}

export function formatRupees(value: number): string {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function num(value: unknown): number | undefined {
  const n = typeof value === 'string' ? Number(value) : (value as number);
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

export function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Inclusive YYYY-MM-DD date window check (missing bounds are open). */
export function isActiveWindow(start?: string, end?: string, now = new Date()): boolean {
  const today = now.toISOString().slice(0, 10);
  if (start && today < start) return false;
  if (end && today > end) return false;
  return true;
}

export function whatsappLink(number: string, message: string): string {
  return `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

/** "8 December 2026" in Indian time; undefined for missing or invalid dates. */
export function formatDate(iso?: string): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? undefined
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
