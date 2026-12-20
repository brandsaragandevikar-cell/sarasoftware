import { dayOf, showDay, showTime } from './dateRanges.ts';
import { isNumeric, sumOf, textOf } from './filters.ts';
import type { Column } from './types.ts';

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface PrintOptions<T> {
  title: string;
  columns: Column<T>[];
  rows: T[];
  landscape: boolean;
  /** Search and filters in words, so the paper shows what was chosen */
  filters: string[];
}

/** The page that is printed: title, filters, all rows with the column names on every sheet, and the totals. */
export function printHtml<T>({ title, columns, rows, landscape, filters }: PrintOptions<T>, now = Date.now()): string {
  const align = (c: Column<T>) => (isNumeric(c.type) ? ' class="n"' : '');
  const totals = columns.some((c) => c.total) && rows.length > 0;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(title)} ${dayOf(now)}</title><style>
@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm 10mm 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt sans-serif; } }
body { font: 9pt/1.35 "Segoe UI", "Nirmala UI", "Noto Sans Gujarati", "Noto Sans Devanagari", Arial, sans-serif; color: #000; margin: 0; }
h1 { font-size: 14pt; margin: 0 0 2pt; } p { margin: 0 0 3pt; color: #333; }
table { width: 100%; border-collapse: collapse; margin-top: 6pt; } thead { display: table-header-group; } tr { break-inside: avoid; }
th, td { border: 0.5pt solid #888; padding: 3pt 4pt; text-align: left; vertical-align: top; overflow-wrap: anywhere; } th { background: #eee; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.n { text-align: right; white-space: nowrap; } .total td { font-weight: bold; border-top: 1.5pt solid #000; }
</style></head><body><h1>${escape(title)}</h1><p>SARA Gandevikar Jewellers &middot; ${showDay(dayOf(now))} ${showTime(now)} &middot; ${rows.length} row${rows.length === 1 ? '' : 's'}</p>
${filters.map((f) => `<p>${escape(f)}</p>`).join('')}
<table><thead><tr>${columns.map((c) => `<th${align(c)}>${escape(c.header)}</th>`).join('')}</tr></thead><tbody>
${rows.map((row) => `<tr>${columns.map((c) => `<td${align(c)}>${escape(textOf(c.type, c.value(row)))}</td>`).join('')}</tr>`).join('\n')}
${totals ? `<tr class="total">${columns.map((c, i) => `<td${align(c)}>${c.total ? escape(textOf(c.type, sumOf(rows, c))) : i === 0 ? 'Total' : ''}</td>`).join('')}</tr>` : ''}
</tbody></table></body></html>`;
}

/** Opens the print window of the browser. There the user can also choose "Save as PDF". */
export function printTable<T>(options: PrintOptions<T>) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  frame.srcdoc = printHtml(options);
  const pageTitle = document.title;
  frame.onload = () => {
    const view = frame.contentWindow!;
    view.onafterprint = () => {
      document.title = pageTitle;
      setTimeout(() => frame.remove(), 500);
    };
    document.title = view.document.title; // the name the browser suggests for the PDF
    view.focus();
    view.print();
  };
  document.body.append(frame);
}
