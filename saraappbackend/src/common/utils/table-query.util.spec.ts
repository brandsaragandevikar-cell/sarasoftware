import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { applyTop, buildTableQuery, endOfDay, orderByOf, parseSort, parseTableFilters, startOfDay, type TableSpec } from './table-query.util';

const spec: TableSpec = {
  number: { kind: 'text', path: ['invoice_number'] },
  customer: { kind: 'text', path: ['customer', 'full_name'] },
  total: { kind: 'number', path: ['total_amount'], sum: 'total_amount' },
  date: { kind: 'date', path: ['purchased_at'] },
  cashier: { kind: 'text', path: ['cashier', 'name'], optional: true },
  note: { kind: 'text', path: ['remarks'], optional: true },
  items: { kind: 'text', path: ['items'], unsortable: true },
};

describe('parseTableFilters', () => {
  it('reads known filters and drops empty ones and unknown columns', () => {
    const result = parseTableFilters(
      JSON.stringify({
        number: { kind: 'text', text: ' 12 ' },
        total: { kind: 'number', min: 10 },
        customer: { kind: 'text', text: '  ' },
        nothing: { kind: 'text', text: 'x' },
        date: { kind: 'date', from: '2026-01-01' },
      }),
      spec,
    );
    expect(result).toEqual({
      number: { kind: 'text', text: '12' },
      total: { kind: 'number', min: 10, max: undefined },
      date: { kind: 'date', from: '2026-01-01', to: undefined },
    });
  });
  it('refuses broken or strange input', () => {
    expect(() => parseTableFilters('{', spec)).toThrow(BadRequestException);
    expect(() => parseTableFilters('[]', spec)).toThrow(BadRequestException);
    expect(() => parseTableFilters(JSON.stringify({ number: { kind: 'sql' } }), spec)).toThrow(BadRequestException);
    expect(() => parseTableFilters(JSON.stringify({ date: { kind: 'date', from: '2026-1-1' } }), spec)).toThrow(BadRequestException);
    expect(() => parseTableFilters(JSON.stringify({ total: { kind: 'top', direction: 'highest', count: 0 } }), spec)).toThrow(BadRequestException);
  });
  it('limits the size of top', () => {
    const r = parseTableFilters(JSON.stringify({ total: { kind: 'top', direction: 'highest', count: 99999999 } }), spec);
    expect(r.total).toEqual({ kind: 'top', direction: 'highest', count: 10000 });
  });
  it('does not follow __proto__ and similar names', () => {
    expect(parseTableFilters('{"__proto__":{"kind":"empty"},"constructor":{"kind":"empty"}}', spec)).toEqual({});
  });
});

describe('parseSort', () => {
  it('knows the column and direction', () => {
    expect(parseSort('total:desc', spec)).toEqual({ id: 'total', desc: true });
    expect(parseSort('total:asc', spec)).toEqual({ id: 'total', desc: false });
  });
  it('ignores unknown and unsortable columns', () => {
    expect(parseSort('password:asc', spec)).toBeNull();
    expect(parseSort('items:asc', spec)).toBeNull();
    expect(parseSort('toString:asc', spec)).toBeNull();
    expect(parseSort(undefined, spec)).toBeNull();
  });
});

describe('buildTableQuery', () => {
  it('joins filters and search words', () => {
    const q = buildTableQuery({
      spec,
      filters: { total: { kind: 'number', min: 5, max: 9 }, date: { kind: 'date', from: '2026-12-01', to: '2026-12-02' }, customer: { kind: 'text', text: 'Asha' } },
      search: 'ring  GOLD',
      searchBy: [(w) => ({ invoice_number: { contains: w } })],
    });
    expect(q.where.AND).toEqual([
      { total_amount: { gte: 5, lte: 9 } },
      { purchased_at: { gte: startOfDay('2026-12-01'), lte: endOfDay('2026-12-02') } },
      { customer: { full_name: { contains: 'Asha', mode: 'insensitive' } } },
      { OR: [{ invoice_number: { contains: 'ring' } }] },
      { OR: [{ invoice_number: { contains: 'gold' } }] },
    ]);
    expect(q.top).toEqual([]);
  });
  it('days start and end in Indian time', () => {
    expect(startOfDay('2026-12-20').toISOString()).toBe('2026-12-19T18:30:00.000Z');
    expect(endOfDay('2026-12-20').toISOString()).toBe('2026-12-20T18:29:59.999Z');
  });
  it('empty and filled', () => {
    const q = buildTableQuery({ spec, filters: { cashier: { kind: 'empty' }, note: { kind: 'filled' }, total: { kind: 'empty' } } });
    expect(q.where.AND[0]).toEqual({ cashier: null });
    expect(q.where.AND[1]).toEqual({ AND: [{ remarks: { not: null } }, { remarks: { not: '' } }] });
    // a column that is never empty: "only empty" finds nothing
    expect(q.where.AND[2]).toEqual({ id: { in: [] } });
  });
  it('nothing asked means no condition', () => {
    expect(buildTableQuery({ spec, filters: {} }).where).toEqual({});
  });
  it('keeps top filters apart', () => {
    const q = buildTableQuery({ spec, filters: { total: { kind: 'top', direction: 'highest', count: 10 } } });
    expect(q.top).toEqual([{ id: 'total', direction: 'highest', count: 10 }]);
    expect(q.where).toEqual({});
  });
});

describe('orderByOf', () => {
  it('sorts by the column, then by id', () => {
    expect(orderByOf(spec, { id: 'customer', desc: false }, [])).toEqual([{ customer: { full_name: 'asc' } }, { id: 'asc' }]);
    expect(orderByOf(spec, { id: 'note', desc: true }, [])).toEqual([{ remarks: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }]);
    expect(orderByOf(spec, { id: 'cashier', desc: true }, [])).toEqual([{ cashier: { name: 'desc' } }, { id: 'asc' }]);
  });
  it('without a sort the normal order stays', () => {
    expect(orderByOf(spec, null, [{ a: 'desc' }])).toEqual([{ a: 'desc' }]);
  });
});

describe('applyTop', () => {
  it('limits the rows to the highest ids found', async () => {
    const calls: any[] = [];
    const delegate = {
      findMany: async (args: any) => {
        calls.push(args);
        return [{ id: 'a' }, { id: 'b' }];
      },
    };
    const query = buildTableQuery({ spec, filters: { total: { kind: 'top', direction: 'highest', count: 2 } } });
    const where = await applyTop(delegate, spec, query);
    expect(calls[0].take).toBe(2);
    expect(calls[0].orderBy).toEqual([{ total_amount: 'desc' }, { id: 'asc' }]);
    expect(where).toEqual({ AND: [{}, { id: { in: ['a', 'b'] } }] });
  });
});
