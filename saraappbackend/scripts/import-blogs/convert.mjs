import sanitizeHtml from 'sanitize-html';

/**
 * Turns an article of the old website into clean HTML for the visual editor of the CMS: headings, paragraphs, lists,
 * quotes, links and photos. The old texts were pasted from Word, with paragraphs written as headings and the like.
 */

/** The article inside a page of the old website */
export function postContent(page) {
  const start = page.indexOf('>', page.indexOf('class="post-content"')) + 1;
  let depth = 1;
  for (const tag of page.slice(start).matchAll(/<(\/?)div\b[^>]*>/g)) {
    depth += tag[1] ? -1 : 1;
    if (depth === 0) return page.slice(start, start + tag.index);
  }
  return page.slice(start);
}

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const BLOCKS = [...HEADINGS, 'p', 'div', 'section', 'li', 'ul', 'ol', 'blockquote', 'figure', 'figcaption', 'tr', 'td', 'th'];
const BULLET = /^[●•·▪‣➤]\s*/;
const SIGN = /^(✨|✔️?|✅|⭐)\s*/u;

const decode = (text) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const encode = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Only letters and numbers, to compare a heading with the title */
const letters = (text) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
const textOf = (runs) => runs.map((r) => r.text).join('');

/** Reads the HTML as a flat list: { type: 'p' | 'h' | 'img', level, runs: [{ text, bold, italic, href }], list, item, quote } */
function read(html) {
  const clean = sanitizeHtml(html, {
    allowedTags: [...BLOCKS, 'b', 'strong', 'i', 'em', 'a', 'br', 'img'],
    allowedAttributes: { a: ['href'], img: ['src'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel', 'data'],
    nonTextTags: ['script', 'style', 'xml', 'textarea', 'noscript'],
  });
  const blocks = [];
  const open = [];
  let runs = [];
  const flush = () => {
    const nearest = open.findLast((o) => HEADINGS.includes(o.tag) || ['p', 'li', 'div', 'figcaption', 'blockquote', 'td', 'th'].includes(o.tag));
    const item = open.findLast((o) => o.tag === 'li');
    const list = item && open.findLast((o) => o.tag === 'ul' || o.tag === 'ol');
    const heading = !item && nearest && HEADINGS.includes(nearest.tag);
    const tidied = tidy(runs);
    runs = [];
    if (tidied.length) blocks.push({ type: heading ? 'h' : 'p', level: heading ? Number(nearest.tag[1]) : 0, runs: tidied, list, item, quote: open.findLast((o) => o.tag === 'blockquote') });
  };
  for (const [, end, tag, attributes, text] of clean.matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) {
      const inside = (tags) => open.some((o) => tags.includes(o.tag));
      runs.push({ text: decode(text), bold: inside(['b', 'strong']), italic: inside(['i', 'em']), href: open.findLast((o) => o.tag === 'a')?.href });
    } else if (tag === 'br') flush();
    else if (tag === 'img') {
      flush();
      const src = /src="([^"]*)"/.exec(attributes)?.[1];
      if (src) blocks.push({ type: 'img', src: decode(src) });
    } else {
      if (BLOCKS.includes(tag)) flush();
      if (end) open.splice(open.findLastIndex((o) => o.tag === tag), 1);
      else open.push({ tag, href: decode(/href="([^"]*)"/.exec(attributes)?.[1] ?? '') });
    }
  }
  flush();
  return blocks;
}

/** One space between words, none at the ends; neighbours with the same look become one */
function tidy(runs) {
  const out = [];
  for (const run of runs) {
    const text = run.text.replace(/[\u200b\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ');
    const last = out.at(-1);
    if (last && last.href === run.href && ((last.bold === run.bold && last.italic === run.italic) || text === ' ')) last.text += text;
    else if (text) out.push({ ...run, text });
  }
  for (const [i, run] of out.entries()) run.text = i > 0 && out[i - 1].text.endsWith(' ') ? run.text.trimStart() : run.text;
  if (out.length) {
    out[0].text = out[0].text.trimStart();
    out.at(-1).text = out.at(-1).text.trimEnd();
  }
  return out.filter((r) => r.text);
}

const isBold = (block) => block.type === 'p' && block.runs.every((r) => r.bold || !/[\p{L}\p{N}]/u.test(r.text));

/** A heading is short and no full sentence */
const looksLikeHeading = (text) => text.length <= 100 && !/[.,;]$/.test(text) && !/^[“"']/.test(text) && /[\p{L}\p{N}]/u.test(text);
const isLongText = (text) => text.length > 120 || (text.length > 70 && /[.!]$/.test(text));

/** Lines with a bullet, or some lines with the same sign, are a list */
function findLists(blocks) {
  const signOf = (b) => (b?.type === 'p' && !b.list ? (BULLET.exec(textOf(b.runs)) ? '●' : SIGN.exec(textOf(b.runs))?.[1]) : undefined);
  const signs = blocks.map(signOf);
  let list = null;
  for (const [i, b] of blocks.entries()) {
    const sign = signs[i];
    if (sign && (sign === '●' || signs[i - 1] === sign || signs[i + 1] === sign)) {
      if (signs[i - 1] !== sign) list = { tag: 'ul' };
      b.list = list;
      b.item = {};
      b.runs[0].text = b.runs[0].text.replace(BULLET, '').replace(SIGN, '');
      b.runs = tidy(b.runs);
    }
  }
  return blocks.filter((b) => b.type === 'img' || b.runs.length);
}

function arrange(blocks, { title, levels, flat, noNumbers }) {
  if (noNumbers) for (const b of blocks) if (b.list?.tag === 'ol') b.list = b.item = undefined;
  blocks = findLists(blocks);
  const toHeading = (b, level) => Object.assign(b, { type: 'h', level, list: undefined, item: undefined, quote: undefined });
  const toText = (b) => Object.assign(b, { type: 'p', level: 0 });

  // A long quote is no quote but the end of the article
  for (const quote of new Set(blocks.map((b) => b.quote).filter(Boolean))) {
    const lines = blocks.filter((b) => b.quote === quote);
    if (lines.some((b) => b.type === 'p' && /^conclusion$/i.test(textOf(b.runs))) || lines.reduce((sum, b) => sum + (b.runs ? textOf(b.runs).length : 0), 0) > 200) {
      for (const b of lines) b.quote = undefined;
    }
  }

  // A list with one short line was a numbered heading; other lists that follow each other are one
  for (const [i, b] of blocks.entries()) {
    if (!b.list) continue;
    const text = textOf(b.runs);
    if (blocks.filter((x) => x.list === b.list).length === 1 && looksLikeHeading(text.replace(/:$/, ''))) {
      toHeading(b, 7).runs = [{ text: text.replace(/\s*:$/, '') }];
    } else if (blocks[i - 1]?.list && blocks[i - 1].list !== b.list && blocks[i - 1].list.tag === b.list.tag) {
      const { list } = b;
      for (const x of blocks) if (x.list === list) x.list = blocks[i - 1].list;
    }
  }

  const wanted = new Map(Object.entries(levels).map(([text, level]) => [letters(text), { text, level }]));
  const used = new Set();
  const wish = (b) => {
    const found = b.type !== 'img' && wanted.get(letters(textOf(b.runs)));
    if (found) used.add(found.text);
    return found || undefined;
  };
  blocks = blocks.filter((b) => wish(b)?.level !== null);

  const top = Math.min(...blocks.filter((b) => b.type === 'h').map((b) => b.level), 6);
  for (const [i, b] of blocks.entries()) {
    if (b.type === 'h' && isLongText(textOf(b.runs))) toText(b);
    if (b.type !== 'p') continue;
    const next = blocks[i + 1];
    const text = textOf(b.runs);
    if (!b.list && /^(introduction|conclusion)$/i.test(text)) toHeading(b, top === 6 ? 2 : top);
    else if (!b.list && !b.quote && next && next.type !== 'h' && isBold(b) && !blocks[i - 1]?.fromBold && looksLikeHeading(text) && !text.endsWith(':')) toHeading(b, top === 6 ? 2 : 6).fromBold = true;
    else if (text.length > 120 && isBold(b)) for (const run of b.runs) run.bold = false;
  }

  const same = blocks.findIndex((b) => b.type === 'h' && letters(textOf(b.runs)) === letters(title));
  if (same >= 0 && same < 3) blocks.splice(same, 1);

  // The title is the h1 of the page: headings are 2, 3, 4 without gaps
  const ranks = [...new Set(blocks.filter((b) => b.type === 'h').map((b) => b.level))].sort((x, y) => x - y);
  let last = 1;
  for (const b of blocks) {
    const level = wish(b)?.level;
    if (level) toHeading(b, level);
    else if (level === 0) for (const run of toText(b).runs) run.bold = false;
    else if (b.type === 'h') b.level = flat ? 2 : Math.min(4, last + 1, 2 + ranks.indexOf(b.level));
    if (b.type === 'h') last = b.level;
  }
  const missing = [...wanted.values()].find((w) => !used.has(w.text));
  if (missing) throw new Error(`This heading of the corrections is not in the article: ${missing.text}`);
  return blocks;
}

export function convert(html, { title = '', link = (href) => href, replace = [], levels = {}, flat = false, noNumbers = false } = {}) {
  const blocks = arrange(read(html), { title, levels, flat, noNumbers });
  const photos = [];
  const links = [];
  const target = (href) => {
    links.push(href);
    return link(href);
  };
  const inline = (block) =>
    block.runs.map((run) => {
      let text = encode(run.text);
      if (block.type !== 'h' && run.italic && !block.runs.every((r) => r.italic)) text = `<em>${text}</em>`;
      if (block.type !== 'h' && run.bold) text = `<strong>${text}</strong>`;
      return { text, href: run.href };
    });
  const content = (block) => {
    const parts = inline(block);
    let out = '';
    for (let i = 0; i < parts.length; ) {
      let j = i;
      while (j < parts.length && parts[j].href === parts[i].href) j += 1;
      const href = parts[i].href ? target(parts[i].href) : null;
      let text = parts.slice(i, j).map((p) => p.text).join('');
      if (href && /^https?:\/\/\S+$/.test(text)) text = encode(href);
      out += href ? `<a href="${encode(href)}">${text}</a>` : text;
      i = j;
    }
    return out;
  };

  let out = '';
  let heading = title;
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if (b.type === 'img') {
      out += `<img src="photo:${photos.length}" alt="${encode(heading)}">`;
      photos.push({ src: b.src, alt: heading });
    } else if (b.type === 'h') {
      heading = textOf(b.runs);
      out += `<h${b.level}>${content(b)}</h${b.level}>`;
    } else if (b.list) {
      const items = [];
      for (; blocks[i]?.list === b.list; i += 1) {
        const last = items.at(-1);
        if (last && last.item === blocks[i].item) last.text += `<p>${content(blocks[i])}</p>`;
        else items.push({ item: blocks[i].item, text: `<p>${content(blocks[i])}</p>` });
      }
      i -= 1;
      out += `<${b.list.tag}>${items.map((item) => `<li>${item.text}</li>`).join('')}</${b.list.tag}>`;
    } else if (b.quote) {
      const quote = b.quote;
      let text = '';
      for (; blocks[i]?.quote === quote; i += 1) text += `<p>${content(blocks[i])}</p>`;
      i -= 1;
      out += `<blockquote>${text}</blockquote>`;
    } else out += `<p>${content(b)}</p>`;
  }
  for (const [from, to] of replace) {
    if (!out.includes(from)) throw new Error(`This text to correct is not in the article: ${from}`);
    out = out.replace(from, to);
  }
  return { html: out, photos, links };
}

/** The website adds the name of the shop to every title itself */
export const plainTitle = (title) => title.replace(/\s*[|–-]\s*SARA Gandevikar(?: Jewellers)?(?: Vadodara)?\s*$/i, '').trim();
