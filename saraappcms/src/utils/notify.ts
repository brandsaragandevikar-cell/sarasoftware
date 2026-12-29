import { toast } from 'sonner';

/** Messages at the top right, in place of the browser's own pop-ups. The page stays usable while one is open. */
type Kind = 'done' | 'check' | 'error';

/** An error stays until the person closes it. */
const DURATION: Record<Kind, number> = { done: 4000, check: 6000, error: Infinity };

/** The text is part of the id, so the same message twice shows once. */
export const noticeOptions = (kind: Kind, text: string) => ({ id: `${kind}:${text}`, duration: DURATION[kind] });

export function errorText(err: unknown, fallback = 'The request failed'): string {
  const text = err instanceof Error ? err.message : err;
  return typeof text === 'string' && text.trim() !== '' ? text : fallback;
}

export const notify = {
  /** Something is finished: "Invoice saved" */
  done(text: string): void {
    toast.success(text, noticeOptions('done', text));
  },
  /** The person must look at something first: "Enter a valid positive amount" */
  check(text: string): void {
    toast.warning(text, noticeOptions('check', text));
  },
  /** Something failed. Shows the reason from the server, else `fallback`. */
  error(err: unknown, fallback?: string): void {
    const text = errorText(err, fallback);
    toast.error(text, noticeOptions('error', text));
  },
};
