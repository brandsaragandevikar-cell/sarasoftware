import * as XLSX from 'xlsx';
import { dayOf, indian, toTime } from './dateRanges.ts';
import { isDate, isEmpty, isNumeric, textOf } from './filters.ts';
import type { Column } from './types.ts';

const EXCEL_CELL_LIMIT = 32_767;
const FORMATS: Partial<Record<Column<unknown>['type'], string>> = {
  money: '#,##0.00',
  weight: '0.000',
  date: 'dd/mm/yyyy',
  datetime: 'dd/mm/yyyy hh:mm',
};

/** A text that Excel would run as a formula gets a ' in front. Phone numbers like +91 98765 43210 are harmless. */
const safeText = (text: string) => (/^[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s]+$/.test(text) ? `'${text}` : text);

/** Wall time in India as the number Excel uses for dates */
const excelDate = (time: number) => indian(time).getTime() / 86_400_000 + 25_569;

export function toWorkbook<T>(sheetName: string, columns: Column<T>[], rows: T[]): XLSX.WorkBook {
  const sheet: XLSX.WorkSheet = XLSX.utils.aoa_to_sheet([columns.map((c) => c.header)]);
  const widths = columns.map((c) => c.header.length);
  rows.forEach((row, r) =>
    columns.forEach((column, c) => {
      const value = column.value(row);
      if (isEmpty(value)) return;
      const text = textOf(column.type, value);
      widths[c] = Math.max(widths[c], Math.min(text.length, 60));
      const time = isDate(column.type) ? toTime(value) : null;
      const cell: XLSX.CellObject = isNumeric(column.type)
        ? { t: 'n', v: Number(value), z: FORMATS[column.type] }
        : time !== null
          ? { t: 'n', v: column.type === 'date' ? Math.floor(excelDate(time)) : excelDate(time), z: FORMATS[column.type] }
          : { t: 's', v: text.slice(0, EXCEL_CELL_LIMIT) };
      sheet[XLSX.utils.encode_cell({ r: r + 1, c })] = cell;
    }),
  );
  const ref = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: Math.max(0, columns.length - 1) } });
  sheet['!ref'] = ref;
  sheet['!autofilter'] = { ref };
  sheet['!cols'] = widths.map((w) => ({ wch: w + 2 }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName.replace(/[[\]*?/\\:]/g, ' ').slice(0, 31));
  return book;
}

/** Numbers and dates without decoration, so other software can read them */
function rawText<T>(column: Column<T>, row: T): string {
  const value = column.value(row);
  if (isEmpty(value)) return '';
  if (isNumeric(column.type)) return String(value);
  const time = isDate(column.type) ? toTime(value) : null;
  if (time !== null) return column.type === 'date' ? dayOf(time) : indian(time).toISOString().slice(0, 16).replace('T', ' ');
  return safeText(textOf(column.type, value));
}

export function toCsv<T>(columns: Column<T>[], rows: T[]): string {
  const quote = (text: string) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);
  const lines = [columns.map((c) => quote(c.header)), ...rows.map((row) => columns.map((c) => quote(rawText(c, row))))];
  // The mark at the start tells Excel that the text is Unicode (Gujarati, Hindi, ₹)
  return `\uFEFF${lines.map((l) => l.join(',')).join('\r\n')}\r\n`;
}

/** For pasting into Excel: one line per row, a tab between the columns */
export function toClipboard<T>(columns: Column<T>[], rows: T[]): string {
  const tidy = (text: string) => text.replace(/[\t\r\n]+/g, ' ');
  return [columns.map((c) => c.header), ...rows.map((row) => columns.map((c) => tidy(rawText(c, row))))].map((l) => l.join('\t')).join('\n');
}

export function toJson<T>(columns: Column<T>[], rows: T[]): string {
  return JSON.stringify(
    rows.map((row) =>
      Object.fromEntries(
        columns.map((c) => {
          const value = c.value(row);
          return [c.id, isEmpty(value) ? null : isNumeric(c.type) ? Number(value) : value];
        }),
      ),
    ),
    null,
    2,
  );
}

export type DownloadFormat = 'xlsx' | 'csv' | 'json';
export function download<T>(format: DownloadFormat, name: string, title: string, columns: Column<T>[], rows: T[]) {
  const file = `${name}-${dayOf(Date.now())}.${format}`;
  if (format === 'xlsx') {
    XLSX.writeFile(toWorkbook(title, columns, rows), file, { compression: true });
    return;
  }
  const blob = format === 'csv' ? new Blob([toCsv(columns, rows)], { type: 'text/csv;charset=utf-8' }) : new Blob([toJson(columns, rows)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
