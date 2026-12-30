/** The bullet or number that Word writes in front of a list item */
const MARKER = /<span[^>]*mso-list:\s*Ignore[^>]*>([^<]*(?:<span[^>]*>[^<]*<\/span>)?)\s*<\/span>/i;

/** Word writes lists as paragraphs with a bullet inside. Neighbouring items become one list. */
function wordLists(html: string): string {
  const items = html.replace(/<p\b([^>]*mso-list:(?!\s*none)[^>]*)>([\s\S]*?)<\/p>/gi, (_, _attributes, inside: string) => {
    const marker = (MARKER.exec(inside)?.[1] ?? '').replace(/<[^>]*>/g, '');
    const kind = /^\s*(?:\d+|[a-z]{1,4})[.)]/i.test(marker) ? 'ol' : 'ul';
    const text = inside.replace(MARKER, '').replace(/<span[^>]*>\s*<\/span>/gi, '').trim();
    return `<li data-list="${kind}">${text}</li>`;
  });
  return items.replace(/<li data-list="(ul|ol)">[\s\S]*?<\/li>(?:\s*<li data-list="\1">[\s\S]*?<\/li>)*/g, (list, kind: string) => `<${kind}>${list.replace(/ data-list="..">/g, '>').replace(/<\/li>\s+/g, '</li>')}</${kind}>`);
}

/**
 * Prepares text that is pasted from Word, Google Docs or a web page for the visual editor, which drops the rest it does
 * not know (colours, fonts). `photos` = how many were left out: only uploaded photos stay.
 */
export function cleanPaste(html: string, origin: string): { html: string; photos: number } {
  let photos = 0;
  const cleaned = wordLists(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<!\[[^\]]*\]>/g, '')
      .replace(/<(style|xml|script)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<\/?[a-z]:[^>]*>/gi, ''),
  )
    .replace(/<p\b[^>]*>(?:\s|&nbsp;|\u00a0)*<\/p>/gi, '')
    // Google Docs wraps everything in a <b> that is not bold
    .replace(/<b\b[^>]*font-weight:\s*normal[^>]*>([\s\S]*)<\/b>/i, '<span>$1</span>')
    // The title of the page is the only h1; the editor has three levels below it
    .replace(/<(\/?)h1\b/gi, '<$1h2')
    .replace(/<(\/?)h[56]\b/gi, '<$1h4')
    .replace(/<img\b[^>]*>/gi, (tag) => {
      const src = /\ssrc=(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag);
      const link = src?.[1] ?? src?.[2] ?? src?.[3] ?? '';
      if (link.startsWith('/uploads/') || (origin && link.startsWith(`${origin}/uploads/`))) return tag;
      photos += 1;
      return '';
    });
  return { html: cleaned, photos };
}
