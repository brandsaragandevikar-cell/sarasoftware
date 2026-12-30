import { BadRequestException } from '@nestjs/common';
import postcss, { type AtRule, type ChildNode, CssSyntaxError, type Declaration, type Root, type Rule } from 'postcss';
import sanitizeHtml from 'sanitize-html';

/**
 * Cleans the text of blog articles. This is the only place that decides which HTML and CSS may reach the website:
 * articles are cleaned when they are saved and again when the website asks for them.
 */

/** RICH = the visual editor, HTML = own HTML and CSS of the writer */
export type ArticleFormat = 'RICH' | 'HTML';
export interface CleanResult {
  html: string;
  css: string;
  /** What was taken out, in words for the writer */
  removed: string[];
}

const TEXT_TAGS = [
  'p', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'br', 'hr', 'ul', 'ol', 'li', 'blockquote',
  'a', 'img', 'figure', 'figcaption', 'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'pre', 'code',
];
const LAYOUT_TAGS = ['div', 'span', 'section', 'article', 'header', 'footer', 'aside', 'nav', 'small', 'mark', 'del', 'ins', 'time', 'dl', 'dt', 'dd', 'details', 'summary', 'center', 'font', 'address', 'picture'];
const TEXT_ATTRIBUTES = {
  a: ['href', 'target', 'rel', 'title'],
  img: ['src', 'alt', 'width', 'height', 'title'],
  ol: ['start', 'type'],
  th: ['colspan', 'rowspan', 'scope'],
  td: ['colspan', 'rowspan'],
};
/** Their content goes too, not only the tag */
const NOTHING_INSIDE = ['script', 'style', 'textarea', 'select', 'option', 'title', 'noscript', 'template', 'svg', 'math', 'object', 'iframe', 'xml'];
const REMOVED_TAGS: Record<string, string> = {
  script: 'a script',
  iframe: 'a frame or video', frame: 'a frame or video', embed: 'a frame or video', object: 'a frame or video', video: 'a frame or video', audio: 'a frame or video',
  form: 'a form', input: 'a form', button: 'a form', select: 'a form', textarea: 'a form',
  svg: 'a drawing (svg)',
  link: 'CSS from another file (link)',
};
const OWN_PHOTO = /^(?:https?:\/\/[^/]+)?(\/uploads\/(?:website|products)\/[a-z0-9_][a-z0-9._-]*)$/i;
const LINK_RELS = ['nofollow', 'sponsored', 'ugc', 'noopener', 'noreferrer'];

/** A list without repeats, in the order of the text */
class Removed {
  readonly list: string[] = [];
  add(what: string) {
    if (!this.list.includes(what)) this.list.push(what);
  }
}

export function cleanArticle({ format, html, css }: { format: ArticleFormat; html: string; css?: string | null }): CleanResult {
  const removed = new Removed();
  const own = format === 'HTML';
  const styles: string[] = [];
  let text = html;
  if (own) {
    if (css?.trim()) styles.push(css.trim());
    // A whole page was pasted: its CSS moves to the CSS box
    text = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi, (_, inside: string) => {
      if (inside.trim()) styles.push(inside.trim());
      return '';
    });
  }

  const cleaned = sanitizeHtml(text, {
    allowedTags: own ? [...TEXT_TAGS, ...LAYOUT_TAGS] : TEXT_TAGS,
    allowedAttributes: { ...TEXT_ATTRIBUTES, '*': own ? ['class', 'id', 'style', 'title', 'lang', 'dir', 'align'] : ['style'] },
    nonTextTags: NOTHING_INSIDE,
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    parseStyleAttributes: false,
    transformTags: {
      '*': (tag, attributes) => {
        const attribs = { ...attributes };
        for (const name of Object.keys(attribs)) if (/^on/i.test(name)) removed.add(`code (${name})`);
        if (REMOVED_TAGS[tag]) removed.add(REMOVED_TAGS[tag]);
        if (attribs.style !== undefined) {
          const style = own ? cleanInlineStyle(attribs.style, removed) : alignmentOnly(attribs.style);
          if (style) attribs.style = style;
          else delete attribs.style;
        }
        if (tag === 'a') cleanLink(attribs, removed);
        if (tag === 'img' && !cleanPhoto(attribs, removed)) return { tagName: 'removed-photo', attribs: {} };
        // The title of the article is the h1 of the page
        return { tagName: tag === 'h1' ? 'h2' : tag, attribs };
      },
    },
  });
  return { html: cleaned.trim(), css: own ? cleanCss(styles.join('\n'), removed) : '', removed: removed.list };
}

function cleanLink(attribs: Record<string, string>, removed: Removed) {
  if (attribs.href !== undefined) {
    // Browsers skip control characters and line breaks in an address
    const href = attribs.href.split('').filter((c) => c.charCodeAt(0) > 32 && c.charCodeAt(0) !== 127).join('');
    const scheme = /^([a-z][a-z0-9.+-]*):/i.exec(href)?.[1]?.toLowerCase();
    if (scheme && !['http', 'https', 'mailto', 'tel'].includes(scheme)) {
      removed.add('a link with code');
      delete attribs.href;
    } else if (/^[\\/]{2}/.test(href)) attribs.href = `https://${href.replace(/^[\\/]+/, '')}`;
  }
  if (attribs.target !== '_blank') delete attribs.target;
  const rel = (attribs.rel ?? '').toLowerCase().split(/\s+/).filter((r) => LINK_RELS.includes(r));
  if (attribs.target && !rel.includes('noopener')) rel.push('noopener');
  if (rel.length) attribs.rel = rel.join(' ');
  else delete attribs.rel;
}

/** Only uploaded photos: the website blocks the others, and they would vanish with the other website. */
function cleanPhoto(attribs: Record<string, string>, removed: Removed): boolean {
  const src = (attribs.src ?? '').trim();
  const own = OWN_PHOTO.exec(src)?.[1];
  if (own) {
    attribs.src = own;
    return true;
  }
  const host = /^(?:https?:)?\/\/([^/?#]+)/i.exec(src)?.[1];
  if (/^data:/i.test(src)) removed.add('a photo inside the text (please upload it)');
  else removed.add(host ? `a photo from another website (${host})` : 'a photo that is not uploaded');
  return false;
}

const alignmentOnly = (style: string) => {
  const align = /(?:^|;)\s*text-align\s*:\s*(left|right|center|justify)\b/i.exec(style)?.[1]?.toLowerCase();
  return align ? `text-align:${align}` : '';
};

function cleanInlineStyle(style: string, removed: Removed): string {
  let first: ChildNode | undefined;
  try {
    first = postcss.parse(`a{${style}}`).first;
  } catch {
    return '';
  }
  if (first?.type !== 'rule') return '';
  return first.nodes
    .filter((node): node is Declaration => node.type === 'decl' && !problemOf(node, removed))
    .map(String)
    .join(';');
}

/* ---------------- CSS ---------------- */

const ALLOWED_AT_RULES = ['media', 'supports', 'container', 'keyframes', '-webkit-keyframes'];

/** Writes escapes out ("u\72l" is "url") and drops comments, so that hidden words are seen */
const plain = (css: string) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex: string) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/\\([\s\S])/g, '$1');

/** True when the line must go; the reason is noted */
function problemOf(decl: Declaration, removed: Removed): boolean {
  const prop = plain(decl.prop).trim().toLowerCase();
  const value = plain(decl.value).toLowerCase();
  if (prop === 'position' && /fixed|sticky/.test(value)) {
    removed.add('a fixed position (position: fixed)');
    return true;
  }
  if (prop === 'behavior' || prop === '-moz-binding' || /expression\s*\(|javascript:/.test(value)) {
    removed.add('code in the CSS');
    return true;
  }
  // Browsers read "\\x.com", "/\x.com" and "http:x.com" like "//x.com", and skip tabs and line breaks in an address
  const address = value.replace(/url\(\s*["']?data:image\/[^"')]*/g, '').replace(/[\t\n\r]/g, '');
  if (/[\\/]{2}|\bhttps?:/.test(address)) {
    removed.add('a CSS file or photo from another website');
    return true;
  }
  return false;
}

function cleanCss(css: string, removed: Removed): string {
  if (!css.trim()) return '';
  let root: Root;
  try {
    root = postcss.parse(css);
  } catch (error) {
    if (error instanceof CssSyntaxError) throw new BadRequestException(`The CSS has a mistake in line ${error.line}: ${error.reason}`);
    throw error;
  }
  const emptied = new Set<Rule>();
  root.walk((node) => {
    if (node.root() !== root) return; // inside something that is gone already
    if (node.type === 'atrule') {
      const name = plain(node.name).toLowerCase();
      if (ALLOWED_AT_RULES.includes(name) && node.name === name) return;
      removed.add(name === 'import' ? 'CSS from another file (@import)' : name === 'font-face' ? 'an own font (@font-face)' : `CSS that is not allowed (@${name})`);
      node.remove();
    } else if (node.type === 'decl' && problemOf(node, removed)) {
      if (node.parent?.type === 'rule') emptied.add(node.parent as Rule);
      node.remove();
    }
  });
  for (const rule of emptied) if (!rule.nodes.length) rule.remove();
  return root.toString().trim();
}

/** Limits CSS to one article: every rule starts with `scope`, and its animations get their own names. */
export function scopeCss(css: string, scope: string): string {
  if (!css.trim()) return '';
  const root = postcss.parse(css);
  const prefix = `${scope.replace(/^\./, '')}-`;
  const animations = new Set<string>();
  const isKeyframes = (node: { type: string }) => node.type === 'atrule' && (node as AtRule).name.endsWith('keyframes');
  root.walkAtRules(/keyframes$/, (rule) => {
    animations.add(rule.params.trim());
    rule.params = prefix + rule.params.trim();
  });
  root.walkRules((rule) => {
    // Nested rules follow the rule around them; the steps of an animation are not selectors
    if (rule.parent?.type === 'rule' || (rule.parent && isKeyframes(rule.parent))) return;
    rule.selector = rule.selectors.map((selector) => scopeSelector(selector, scope)).join(', ');
  });
  root.walkDecls(/^(-webkit-)?animation(-name)?$/, (decl) => {
    decl.value = decl.value.replace(/[\w-]+/g, (word) => (animations.has(word) ? prefix + word : word));
  });
  // "</style>" inside a text would end the CSS of the page
  return root.toString().replace(/<\//g, '<\\/');
}

function scopeSelector(selector: string, scope: string): string {
  let rest = selector.trim();
  let start = scope;
  let page = /^(?:html|body|:root)(?![\w-])([^\s>+~]*)\s*/i.exec(rest);
  while (page) {
    start += page[1];
    rest = rest.slice(page[0].length).replace(/^>\s*(?=body(?![\w-]))/i, '');
    page = /^(?:html|body|:root)(?![\w-])([^\s>+~]*)\s*/i.exec(rest);
  }
  // "body ~ x" would reach what stands next to the article
  if (/^[+~]/.test(rest)) return ':not(*)';
  return rest ? `${start} ${rest}` : start;
}
