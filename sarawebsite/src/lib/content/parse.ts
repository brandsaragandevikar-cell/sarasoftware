/** A content block: an optional heading followed by paragraphs (and bullet lists). */
export type PageBlock = { heading?: string; paragraphs: string[]; bullets?: string[] };

/**
 * Turns CMS text into blocks: blank line = new paragraph, "## " = heading, "- " = bullet.
 * Text only; HTML is never rendered, so content cannot inject markup.
 */
export function parseContent(text: string): PageBlock[] {
  const blocks: PageBlock[] = [{ paragraphs: [] }];
  const current = () => blocks[blocks.length - 1];
  for (const chunk of text.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
    let para: string[] = [];
    const flush = () => {
      if (para.length) current().paragraphs.push(para.join(' '));
      para = [];
    };
    for (const line of lines) {
      if (/^#{1,3}\s+/.test(line)) {
        flush();
        blocks.push({ heading: line.replace(/^#{1,3}\s+/, ''), paragraphs: [] });
      } else if (/^[-*•]\s+/.test(line)) {
        flush();
        (current().bullets ??= []).push(line.replace(/^[-*•]\s+/, ''));
      } else {
        para.push(line);
      }
    }
    flush();
  }
  return blocks.filter((b) => b.heading || b.paragraphs.length || b.bullets?.length);
}
