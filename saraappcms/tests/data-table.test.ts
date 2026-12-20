import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as XLSX from 'xlsx';
import { DATE_PRESETS, dayOf } from '../src/components/DataTable/dateRanges.ts';
import { toClipboard, toCsv, toJson, toWorkbook } from '../src/components/DataTable/exportData.ts';
import { choicesOf, compareValues, describeFilter, findRows, isActive, searchTextOf, sumOf, textOf } from '../src/components/DataTable/filters.ts';
import { printHtml } from '../src/components/DataTable/printTable.ts';
import type { Column, Filters } from '../src/components/DataTable/types.ts';

interface Bill {
  no: string;
  date: string | null;
  customer?: string;
  total: number | null;
  weight?: number;
  status: string;
  branches?: string[];
}
const columns: Column<Bill>[] = [
  { id: 'no', header: 'Bill no', type: 'text', value: (b) => b.no },
  { id: 'date', header: 'Date', type: 'datetime', value: (b) => b.date },
  { id: 'customer', header: 'Customer', type: 'text', value: (b) => b.customer },
  { id: 'total', header: 'Total', type: 'money', value: (b) => b.total, total: true },
  { id: 'weight', header: 'Weight', type: 'weight', value: (b) => b.weight, total: true },
  { id: 'status', header: 'Status', type: 'choice', value: (b) => b.status },
  { id: 'branches', header: 'Branches', type: 'choice', value: (b) => b.branches },
];
const bills: Bill[] = [
  { no: 'INV-9', date: '2026-12-19T18:29:59.000Z', customer: 'Meena Shah', total: 125000, weight: 0.1, status: 'PAID', branches: ['GOLD', 'WAG'] }, // 19 Dec 23:59:59
  { no: 'INV-10', date: '2026-12-19T18:30:00.000Z', customer: 'મીના શાહ', total: 66736.5, weight: 0.2, status: 'PENDING', branches: ['GOLD'] }, // 20 Dec 00:00
  { no: 'INV-100', date: '2026-03-31T18:29:00.000Z', customer: '=HYPERLINK("x")', total: 0, status: 'PAID' }, // 31 Mar
  { no: 'INV-11', date: null, customer: '', total: null, status: 'CANCELLED', branches: [] },
];
const now = Date.parse('2026-12-20T05:00:00Z');
const find = (search: string, filters: Filters = {}) => findRows(bills, columns, search, filters, (b) => searchTextOf(b, columns), now).map((b) => b.no);

describe('date ranges', () => {
  const range = (id: string, today: string) => DATE_PRESETS.find((p) => p.id === id)!.range(today);
  it('gives the right days', () => {
    const t = '2026-12-20';
    assert.deepEqual(range('7d', t), { from: '2026-12-14', to: t });
    assert.deepEqual(range('last-month', t), { from: '2026-11-01', to: '2026-11-30' });
    assert.deepEqual(range('1m', t), { from: '2026-11-20', to: t });
    assert.deepEqual(range('6m', t), { from: '2026-06-20', to: t });
    assert.deepEqual(range('5y', t), { from: '2021-12-20', to: t });
  });
  it('handles month ends, leap years and January', () => {
    assert.deepEqual(range('1m', '2027-03-31').from, '2027-02-28');
    assert.deepEqual(range('1m', '2028-03-31').from, '2028-02-29');
    assert.deepEqual(range('1y', '2028-02-29').from, '2027-02-28');
    assert.deepEqual(range('last-month', '2027-01-15'), { from: '2026-12-01', to: '2026-12-31' });
    assert.deepEqual(range('yesterday', '2027-01-01').from, '2026-12-31');
  });
  it('changes the financial year on 1 April', () => {
    assert.deepEqual(range('this-fy', '2027-03-31'), { from: '2026-04-01', to: '2027-03-31' });
    assert.deepEqual(range('this-fy', '2027-04-01'), { from: '2027-04-01', to: '2027-04-01' });
    assert.deepEqual(range('last-fy', '2027-04-01'), { from: '2026-04-01', to: '2027-03-31' });
  });
  it('uses Indian midnight', () => {
    assert.equal(dayOf(Date.parse('2026-12-19T18:29:59Z')), '2026-12-19');
    assert.equal(dayOf(Date.parse('2026-12-19T18:30:00Z')), '2026-12-20');
    assert.deepEqual(find('', { date: { kind: 'date', preset: 'today' } }), ['INV-10']);
    assert.deepEqual(find('', { date: { kind: 'date', to: '2026-12-19' } }), ['INV-9', 'INV-100']);
    assert.deepEqual(find('', { date: { kind: 'date', preset: 'last-fy' } }), ['INV-100']);
  });
});

describe('search and filters', () => {
  it('finds words in any column, in any order and any letter size', () => {
    assert.deepEqual(find('shah MEENA'), ['INV-9']);
    assert.deepEqual(find('મીના'), ['INV-10']);
    assert.deepEqual(find('1,25,000'), ['INV-9']);
    assert.deepEqual(find('₹125000'), ['INV-9']);
    assert.deepEqual(find('wag'), ['INV-9']);
    assert.deepEqual(find('meena cancelled'), []);
    assert.equal(find('   ').length, 4);
  });
  it('finds a phone number with and without spaces', () => {
    const phone: Column<string>[] = [{ id: 'p', header: 'Phone', type: 'text', value: (p) => p }];
    const hit = (q: string) => findRows(['+91 98765 43210'], phone, q, {}, (r) => searchTextOf(r, phone), now).length;
    assert.deepEqual([hit('9876543210'), hit('98765 43210'), hit('+91 98765'), hit('1234')], [1, 1, 1, 0]);
  });
  it('filters columns together', () => {
    assert.deepEqual(find('', { status: { kind: 'choice', values: ['PAID'] }, total: { kind: 'number', min: 1 } }), ['INV-9']);
    assert.deepEqual(find('', { branches: { kind: 'choice', values: ['GOLD'] } }), ['INV-9', 'INV-10']);
    assert.deepEqual(find('', { customer: { kind: 'empty' } }), ['INV-11']);
    assert.deepEqual(find('', { total: { kind: 'empty' } }), ['INV-11']); // 0 is a value
    assert.deepEqual(find('', { total: { kind: 'number', max: 0 } }), ['INV-100']);
    assert.deepEqual(find('', { weight: { kind: 'filled' } }), ['INV-9', 'INV-10']);
  });
  it('takes highest and lowest from the rows the other filters found', () => {
    assert.deepEqual(find('', { total: { kind: 'top', direction: 'highest', count: 1 } }), ['INV-9']);
    assert.deepEqual(find('', { total: { kind: 'top', direction: 'lowest', count: 2 } }), ['INV-10', 'INV-100']);
    assert.deepEqual(find('', { total: { kind: 'top', direction: 'highest', count: 1 }, status: { kind: 'choice', values: ['PENDING'] } }), ['INV-10']);
  });
  it('ignores filters that are not filled in', () => {
    assert.ok(!isActive({ kind: 'text', text: ' ' }) && !isActive({ kind: 'choice', values: [] }) && !isActive({ kind: 'number' }) && !isActive({ kind: 'date' }));
  });
  it('sorts codes by their number, and adds without rounding errors', () => {
    assert.deepEqual(['GER-10', 'ger-9', 'GER-100'].sort((a, b) => compareValues('text', a, b)), ['ger-9', 'GER-10', 'GER-100']);
    assert.equal(sumOf(bills, columns[4]), 0.3);
    assert.deepEqual(choicesOf(bills, columns[6]), [{ value: 'GOLD', count: 2 }, { value: 'WAG', count: 1 }]);
  });
  it('describes filters in words', () => {
    assert.equal(describeFilter('money', { kind: 'number', min: 50000 }), '₹50,000 and more');
    assert.equal(describeFilter('date', { kind: 'date', from: '2026-04-01', to: '2026-12-20' }), '01/04/2026 to 20/12/2026');
    assert.equal(textOf('datetime', bills[1].date), '20/12/2026 00:00');
  });
});

describe('download and print', () => {
  it('writes real numbers and dates to Excel', () => {
    const book = XLSX.read(XLSX.write(toWorkbook('Bills: 2026/27 [all]', columns, bills), { type: 'buffer', bookType: 'xlsx' }), { cellNF: true });
    const sheet = book.Sheets[book.SheetNames[0]];
    assert.equal(sheet.D3.v, 66736.5);
    assert.equal(sheet.B3.w, '20/12/2026 00:00');
    assert.equal(sheet.B2.w, '19/12/2026 23:59');
    assert.deepEqual([sheet.C4.t, sheet.C4.v, sheet.C4.f], ['s', '=HYPERLINK("x")', undefined]);
    assert.equal(sheet.D5, undefined); // empty stays empty
    assert.equal(sheet.C3.v, 'મીના શાહ');
  });
  it('writes CSV that is safe in Excel', () => {
    const csv = toCsv(columns, bills).split('\r\n');
    assert.equal(csv[0], '\uFEFFBill no,Date,Customer,Total,Weight,Status,Branches');
    assert.equal(csv[1], 'INV-9,2026-12-19 23:59,Meena Shah,125000,0.1,PAID,"GOLD, WAG"');
    assert.ok(csv[3].includes(`"'=HYPERLINK(""x"")"`));
    const phone: Column<string>[] = [{ id: 'p', header: 'Phone', type: 'text', value: (p) => p }];
    assert.equal(toCsv(phone, ['+91 98765 43210', '-2+cmd|x']), `\uFEFFPhone\r\n+91 98765 43210\r\n'-2+cmd|x\r\n`);
    assert.equal(toClipboard(phone, ['a\tb\nc']), 'Phone\na b c');
  });
  it('writes JSON with types', () => {
    assert.deepEqual(JSON.parse(toJson(columns, [bills[3]]))[0], { no: 'INV-11', date: null, customer: null, total: null, weight: null, status: 'CANCELLED', branches: null });
  });
  it('prints safe text and totals', () => {
    const html = printHtml({ title: 'Bills', columns, rows: [...bills, { no: '<img src=x>', date: null, total: 1, status: 'PAID' }], landscape: true, filters: ['Status: PAID'] }, now);
    assert.ok(!html.includes('<img') && html.includes('A4 landscape') && html.includes('Status: PAID') && html.includes('₹1,91,737.5'));
  });
});
