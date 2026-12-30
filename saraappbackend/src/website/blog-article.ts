import { BadRequestException } from '@nestjs/common';
import { Status, WebsiteBlogFormat, type WebsiteBlogPost } from '@prisma/client';
import { cleanArticle, scopeCss, type CleanResult } from './blog-html';

const IST_MS = 330 * 60_000;
/** The day in India: "2026-12-29" */
const indiaDay = (time: Date) => new Date(time.getTime() + IST_MS).toISOString().slice(0, 10);

const hasContent = (html: string) => /<img\b/i.test(html) || html.replace(/<[^>]*>|&nbsp;|\s/g, '') !== '';

type Changes = Record<string, unknown>;

/**
 * Prepares an article for the database (changes `data`) and returns what was removed from its text.
 * `existing` is the saved article, or null for a new one.
 */
export function prepareArticle(data: Changes, existing: Partial<WebsiteBlogPost> | null, now = new Date()): string[] {
  const removed = prepareContent(data, existing);
  preparePublishDate(data, existing, now);
  rememberAddress(data, existing, now);
  if (Array.isArray(data.category_ids)) {
    const ids = (data.category_ids as string[]).map((id) => ({ id }));
    data.categories = existing ? { set: ids } : { connect: ids };
  }
  delete data.category_ids;
  return removed;
}

function prepareContent(data: Changes, existing: Partial<WebsiteBlogPost> | null): string[] {
  if (!['content', 'content_format', 'content_css'].some((key) => key in data)) return [];
  const pick = (key: 'content' | 'content_format' | 'content_css') => (key in data ? data[key] : existing?.[key]);
  const format = (pick('content_format') ?? WebsiteBlogFormat.TEXT) as WebsiteBlogFormat;
  if (format === WebsiteBlogFormat.TEXT) return [];
  const clean = cleanArticle({ format, html: (pick('content') as string | undefined) ?? '', css: pick('content_css') as string | null });
  if (!hasContent(clean.html)) throw new BadRequestException('The article has no text yet');
  data.content = clean.html;
  data.content_css = clean.css || null;
  return clean.removed;
}

function preparePublishDate(data: Changes, existing: Partial<WebsiteBlogPost> | null, now: Date) {
  const before = existing?.published_at ?? null;
  // The CMS sends the day only; the same day again must not move the article within that day
  if (before && data.published_at instanceof Date && indiaDay(data.published_at) === indiaDay(before)) data.published_at = before;
  // A live article always needs a publish date: keep the existing one (or use now) if the field was cleared
  const live = (data.status ?? existing?.status) === Status.ACTIVE;
  if (live && !data.published_at && (data.published_at === null || !before)) data.published_at = before ?? now;
}

/** A live article that gets a new address stays reachable under the earlier one. */
function rememberAddress(data: Changes, existing: Partial<WebsiteBlogPost> | null, now: Date) {
  if (!existing?.slug || !data.slug || data.slug === existing.slug) return;
  const wasLive = existing.published_at && existing.published_at <= now && existing.status !== Status.DRAFT;
  const known = ((data.old_addresses ?? existing.old_addresses ?? []) as string[]).filter((path) => path !== `/blog/${data.slug as string}`);
  if (wasLive) data.old_addresses = [...known, `/blog/${existing.slug}`];
  else if (known.length !== (existing.old_addresses ?? []).length) data.old_addresses = known;
}

/** "2026-12-29" is midnight in India, not 5:30 in the morning */
export const publishDate = (value: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+05:30` : value);

export type ArticlePreview = CleanResult & { scope: string };

/** The article as the website gets it: cleaned, and its CSS limited to the element with the class `scope`. */
export function articleForWebsite(article: { content: string; content_format: WebsiteBlogFormat; content_css?: string | null }, id: string): ArticlePreview {
  const scope = `blog-own-${id.replace(/[^a-z0-9]/gi, '').slice(0, 8)}`;
  if (article.content_format === WebsiteBlogFormat.TEXT) return { html: article.content, css: '', scope, removed: [] };
  const clean = cleanArticle({ format: article.content_format, html: article.content, css: article.content_css });
  return { ...clean, css: scopeCss(clean.css, `.${scope}`), scope };
}
