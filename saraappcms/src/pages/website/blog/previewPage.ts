import { escapeHtml } from './article.ts';

/** The look of an article on the website, in short. Keep it like .prose-sara and .article-text in sarawebsite/src/app/globals.css. */
const STYLE = `
*{box-sizing:border-box}
body{margin:0;background:#fffefa;color:#2b2420;font:16px/1.6 Poppins,system-ui,sans-serif}
main{max-width:50rem;margin:0 auto;padding:1.5rem 1rem 4rem}
h1,h2{font-family:Outfit,Poppins,system-ui,sans-serif;font-weight:400;line-height:1.2}
h1{font-size:2.25rem;margin:0}
.day{margin:.75rem 0 1.5rem;font-size:.875rem;color:#7a6e64}
.wide{display:block;width:100%;height:auto;max-height:70vh;object-fit:contain;background:#f4eef8}
.card{display:block;width:100%;aspect-ratio:1200/630;object-fit:cover;border-radius:16px;margin-bottom:2rem}
.text{overflow-wrap:break-word}
.text h2{font-size:1.5rem;margin:2rem 0 .75rem}
.text h3{font-size:1.125rem;font-weight:500;line-height:1.2;margin:1.5rem 0 .5rem}
.text :is(h4,h5,h6){font-size:1rem;font-weight:600;line-height:1.2;margin:1.25rem 0 .5rem}
.text :is(p,li){color:#5e534b;margin:0 0 .75rem}
.text :is(ul,ol){margin:0 0 1rem;padding-left:1.4rem}
.text li>p{margin-bottom:.25rem}
.text a{color:#662d91}
.text img{display:block;height:auto;max-width:100%;margin:1.5rem auto;border-radius:16px}
.text blockquote{margin:1.5rem 0;padding:.25rem 0 .25rem 1.25rem;border-left:3px solid #c39a3f}
.text hr{margin:2rem 0;border:0;border-top:1px solid #eadfcb}
.text table{display:block;width:fit-content;max-width:100%;overflow-x:auto;margin:1.5rem 0;border-collapse:collapse}
.text :is(th,td){min-width:6rem;padding:.5rem .75rem;border:1px solid #eadfcb;text-align:left;vertical-align:top;color:#5e534b}
.text th{background:#f4eef8;color:#2b2420}
.text :is(th,td)>p{margin:0}
.own{contain:layout;overflow:clip}`;

export interface PreviewParts {
  title: string;
  date: string;
  author: string;
  categories: string[];
  /** Full links */
  banner?: string;
  card?: string;
  /** Cleaned by the server, like the CSS */
  html: string;
  css: string;
  scope: string;
}

/** A whole page for the closed frame of the preview, which runs no scripts. */
export function previewPage(p: PreviewParts): string {
  const photo = (src: string, name: string) => `<img class="${name}" src="${escapeHtml(src)}" alt="">`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base target="_blank"><style>${STYLE}</style></head><body>
${p.banner ? photo(p.banner, 'wide') : ''}<main><h1>${escapeHtml(p.title)}</h1><p class="day">${escapeHtml([p.date, p.author, ...p.categories].filter(Boolean).join(' · '))}</p>
${p.card && !p.banner ? photo(p.card, 'card') : ''}<style>${p.css}</style><div class="text${p.css ? ' own' : ''}"><div class="${escapeHtml(p.scope)}">${p.html}</div></div></main></body></html>`;
}
