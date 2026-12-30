import { z } from 'zod';
import { indiaDay, showDayMonth } from '../../../utils/date.ts';
import { webAddress } from '../../../utils/formSchemas.ts';

export interface BlogCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  sort_order: number;
  _count?: { posts: number };
}

/** An article as the list gets it, without its text */
export interface ArticleRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image: string | null;
  status: string;
  published_at: string | null;
  tags: string[];
  author: string | null;
  updated_at: string;
  categories: Pick<BlogCategory, 'id' | 'name' | 'slug'>[];
}

/** RICH = visual editor, HTML = own HTML and CSS (a new article starts with it), TEXT = plain articles from before 2027; they open in the visual editor */
export interface Article extends ArticleRow {
  banner_image: string | null;
  content: string;
  content_format: 'TEXT' | 'RICH' | 'HTML';
  content_css: string | null;
  seo_title: string | null;
  seo_description: string | null;
  focus_keyword: string | null;
}

export type ArticleState = 'Live' | 'Planned' | 'Draft' | 'Hidden';

/** What visitors see now: an active article with a day in the future is only planned. */
export function stateOf(article: Pick<ArticleRow, 'status' | 'published_at'>, now = Date.now()): { state: ArticleState; text: string } {
  if (article.status === 'DRAFT') return { state: 'Draft', text: 'Draft' };
  if (article.status !== 'ACTIVE') return { state: 'Hidden', text: 'Hidden' };
  if (article.published_at && Date.parse(article.published_at) > now) return { state: 'Planned', text: `Starts ${showDayMonth(article.published_at)}` };
  return { state: 'Live', text: 'Live' };
}

/* ---------------- Text ---------------- */

export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The words of an HTML text */
export const plainText = (html: string) =>
  html
    .replace(/<(?:style|script)\b[\s\S]*?<\/(?:style|script)\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

/** Plain articles: a blank line starts a paragraph, "## " a heading, "- " a list. Same rules as the website (lib/content/parse.ts). */
export function textToHtml(text: string): string {
  const out: string[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];
  const close = () => {
    if (paragraph.length) out.push(`<p>${paragraph.join(' ')}</p>`);
    if (list.length) out.push(`<ul>${list.map((item) => `<li><p>${item}</p></li>`).join('')}</ul>`);
    paragraph = [];
    list = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = escapeHtml(raw.trim());
    const heading = /^#{1,3}\s+(.*)/.exec(line);
    const item = /^[-*•]\s+(.*)/.exec(line);
    if (!line || heading || (item ? paragraph.length : list.length)) close();
    if (heading) out.push(`<h2>${heading[1]}</h2>`);
    else if (item) list.push(item[1]);
    else if (line) paragraph.push(line);
  }
  close();
  return out.join('');
}

/** Saved texts name own photos without the server ("/uploads/..."), so they survive a move; the editor needs the full link. */
export const toEditor = (html: string, origin: string) => html.replace(/(<img\b[^>]*?\ssrc=")(\/uploads\/)/gi, `$1${origin}$2`);
export const toServer = (html: string, origin: string) => html.split(`src="${origin}/uploads/`).join('src="/uploads/').replace(/(?:<p><\/p>)+$/, '');

/** Size of a photo in the text: as wide as the column, and not higher than most of a screen. The file itself stays sharp. */
export function shownSize({ width, height }: { width?: number; height?: number }): { width?: number; height?: number } {
  if (!width || !height) return {};
  const scale = Math.min(1, 800 / width, 560 / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** HTML of the visual editor, readable in the code box */
export const linesOf = (html: string) =>
  html
    .replace(/(<\/(?:p|h[2-6]|ul|ol|li|blockquote|table|tbody|tr)>|<(?:ul|ol|table|tbody|tr|blockquote)\b[^>]*>|<hr[^>]*>|(?<=>)<img\b[^>]*>)(?=<)/g, '$1\n')
    // The text of a list item stays next to it
    .replace(/<\/p>\n<\/(li|td|th)>/g, '</p></$1>');

/** A web address from a title, by the same rules as the server. Empty when the title has no English letters. */
export const slugOf = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 100)
    .replace(/-+$/, '');

/** Completes what was typed as a link; null when it cannot be one. */
export function linkFrom(typed: string): string | null {
  const text = typed.trim();
  if (/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)\S+$/i.test(text)) return text;
  if (/^[^\s@:/]+@[^\s@/]+\.[a-z]{2,}$/i.test(text)) return `mailto:${text}`;
  return /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i.test(text) ? `https://${text}` : null;
}

/* ---------------- Form ---------------- */

const upTo = (max: number) => z.string().max(max, `Not more than ${max} letters`);

export const articleSchema = z.object({
  title: upTo(200).refine((t) => t.trim() !== '', 'Please fill in the title'),
  slug: webAddress.max(120, 'Not more than 120 letters'),
  excerpt: upTo(500),
  category_ids: z.array(z.string()),
  tags: z.string(),
  author: upTo(80),
  cover_image: z.string(),
  banner_image: z.string(),
  content_format: z.enum(['RICH', 'HTML']),
  content: z
    .string()
    .max(200_000, 'The article is too long. Please split it into two')
    .refine((html) => plainText(html) !== '' || /<img\b/i.test(html), 'Please write the text of the article'),
  content_css: upTo(50_000),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']),
  /** A day: "2027-01-05" */
  published_at: z.string(),
  seo_title: upTo(160),
  seo_description: upTo(300),
  focus_keyword: upTo(100),
});
export type ArticleForm = z.infer<typeof articleSchema>;

/** The form of a saved article, or of a new one */
export function formOf(article: Article | null): ArticleForm {
  const plain = article?.content_format === 'TEXT';
  return {
    title: article?.title ?? '',
    slug: article?.slug ?? '',
    excerpt: article?.excerpt ?? '',
    category_ids: article?.categories.map((c) => c.id) ?? [],
    tags: article?.tags.join(', ') ?? '',
    author: article?.author ?? '',
    cover_image: article?.cover_image ?? '',
    banner_image: article?.banner_image ?? '',
    content_format: !article || article.content_format === 'HTML' ? 'HTML' : 'RICH',
    content: plain ? textToHtml(article.content) : (article?.content ?? ''),
    content_css: article?.content_css ?? '',
    status: (article?.status as ArticleForm['status'] | undefined) ?? 'DRAFT',
    published_at: article?.published_at ? indiaDay(article.published_at) : '',
    seo_title: article?.seo_title ?? '',
    seo_description: article?.seo_description ?? '',
    focus_keyword: article?.focus_keyword ?? '',
  };
}

const tagsOf = (typed: string) => {
  const seen = new Set<string>();
  return typed
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()));
};

/** What the server gets */
export const bodyOf = (form: ArticleForm) => ({ ...form, title: form.title.trim(), tags: tagsOf(form.tags) });

/** Nothing was changed. Both hold the same boxes; the categories are the only list. */
export const sameForm = (a: ArticleForm, b: ArticleForm) => (Object.keys(a) as (keyof ArticleForm)[]).every((key) => String(a[key]) === String(b[key]));
