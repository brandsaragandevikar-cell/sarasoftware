import { formOf, type ArticleForm } from './article.ts';

/**
 * A copy of unsaved text in this browser, for a closed window, the Back button or a power cut.
 * It is only a help: when the browser's storage is full or blocked, writing goes on without it.
 */
const keyOf = (person: string, article: string) => `sara-blog:${person}:${article}`;

export function saveCopy(person: string, article: string, form: ArticleForm, now = Date.now(), storage: Storage = localStorage): boolean {
  try {
    storage.setItem(keyOf(person, article), JSON.stringify({ form, savedAt: now }));
    return true;
  } catch {
    return false;
  }
}

export function readCopy(person: string, article: string, storage: Storage = localStorage): { form: ArticleForm; savedAt: number } | null {
  try {
    const copy = JSON.parse(storage.getItem(keyOf(person, article)) ?? 'null');
    // Boxes that were added to the form later get their empty value
    return copy?.form && typeof copy.savedAt === 'number' ? { form: { ...formOf(null), ...copy.form }, savedAt: copy.savedAt } : null;
  } catch {
    return null;
  }
}

export function dropCopy(person: string, article: string, storage: Storage = localStorage): void {
  try {
    storage.removeItem(keyOf(person, article));
  } catch {
    // nothing was stored
  }
}
