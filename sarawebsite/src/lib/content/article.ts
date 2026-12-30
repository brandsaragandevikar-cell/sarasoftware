import { slugify } from '../utils/format.ts';

/** An article of the visual editor, or with own HTML and CSS. The backend has cleaned it (saraappbackend/src/website/blog-html.ts). */
export type PreparedArticle = {
  html: string;
  /** Main headings, for "In this article" */
  headings: { id: string; text: string }[];
  words: number;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name])
    .replace(/\s+/g, ' ')
    .replace(/ ([?!.,:;])/g, '$1')
    .trim();
}

/** Links photos to the server, lets them load when they are needed, and gives headings an address (#...). */
export function prepareArticle(html: string, origin: string): PreparedArticle {
  const headings: PreparedArticle['headings'] = [];
  let count = 0;
  const ready = html
    .replace(/<img /g, '<img loading="lazy" decoding="async" ')
    .replace(/(<img [^>]*?src=")(\/uploads\/)/g, `$1${origin}$2`)
    .replace(/<h([23])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (_, level: string, attributes: string, inside: string) => {
      count += 1;
      const text = plainText(inside);
      const own = /\sid="([^"]+)"/.exec(attributes)?.[1];
      const id = own ?? `${slugify(text) || 'part'}-${count}`;
      if (level === '2' && text) headings.push({ id, text });
      return `<h${level}${attributes}${own ? '' : ` id="${id}"`}>${inside}</h${level}>`;
    });
  const text = plainText(html);
  return { html: ready, headings, words: text ? text.split(' ').length : 0 };
}
