import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { DATE_PRESETS } from './dateRanges.ts';
import { choicesOf, describeFilter, isActive, isDate, isNumeric } from './filters.ts';
import { Popover } from './Popover';
import type { Column, Filter } from './types.ts';

const field = 'w-full min-w-0 bg-canvas border border-fg/10 rounded-lg px-2 py-1.5 text-xs font-normal normal-case tracking-normal text-heading outline-none focus:border-info-500 focus:ring-1 focus:ring-info-500';
const option = (chosen: boolean) =>
  `rounded-lg border px-2 py-1.5 text-left text-xs transition ${chosen ? 'border-info-500 bg-info-500/10 text-info-400' : 'border-fg/10 hover:bg-fg/5'}`;

interface Props<T> {
  column: Column<T>;
  rows: T[];
  filter: Filter | undefined;
  onChange: (filter: Filter | undefined) => void;
  /** Server lists: every value of the column with its count. Without it the values come from `rows`. */
  choices?: Array<{ value: string; count: number }>;
}

/** The search of one column. Which one it is follows from the type of the column. */
export function ColumnFilter<T>({ column, rows, filter, onChange, choices }: Props<T>) {
  const active = isActive(filter);
  if (column.type === 'text') {
    const text = filter?.kind === 'text' ? filter.text : '';
    return (
      <div className="flex gap-1">
        <input
          value={text}
          onChange={(e) => onChange(e.target.value ? { kind: 'text', text: e.target.value } : undefined)}
          placeholder={filter?.kind === 'empty' ? 'Empty' : filter?.kind === 'filled' ? 'Not empty' : 'Search'}
          aria-label={`Search in ${column.header}`}
          className={`${field} min-w-24`}
        />
        <Popover label={`More for ${column.header}`} button={<ChevronDown className="w-3 h-3" />} className="rounded-lg border border-fg/10 px-1 text-ink-400 hover:bg-fg/5" panelClassName="w-44">
          {(close) => <EmptyChoice filter={filter} onChange={(f) => { onChange(f); close(); }} />}
        </Popover>
      </div>
    );
  }
  return (
    <Popover
      label={`Filter ${column.header}`}
      className={`${field} flex items-center justify-between gap-1 text-left ${active ? 'border-info-500 text-info-400' : 'text-ink-400'}`}
      button={
        <>
          <span className="truncate max-w-40">{active ? describeFilter(column.type, filter) : 'All'}</span>
          <ChevronDown className="w-3 h-3 shrink-0" />
        </>
      }
    >
      {(close) => (
        <div className="space-y-3">
          {isNumeric(column.type) && <NumberFilter filter={filter} onChange={onChange} close={close} />}
          {isDate(column.type) && <DateFilter filter={filter} onChange={onChange} close={close} />}
          {column.type === 'choice' && <ChoiceFilter column={column} rows={rows} filter={filter} onChange={onChange} choices={choices} />}
          <EmptyChoice filter={filter} onChange={(f) => { onChange(f); close(); }} />
        </div>
      )}
    </Popover>
  );
}

type Part = { filter: Filter | undefined; onChange: (filter: Filter | undefined) => void; close: () => void };

function EmptyChoice({ filter, onChange }: Omit<Part, 'close'>) {
  return (
    <div className="grid gap-1.5">
      <button type="button" className={option(!isActive(filter))} onClick={() => onChange(undefined)}>All</button>
      <button type="button" className={option(filter?.kind === 'empty')} onClick={() => onChange({ kind: 'empty' })}>Only empty</button>
      <button type="button" className={option(filter?.kind === 'filled')} onClick={() => onChange({ kind: 'filled' })}>Only not empty</button>
    </div>
  );
}

function NumberFilter({ filter, onChange, close }: Part) {
  const now = filter?.kind === 'number' ? filter : undefined;
  const [min, setMin] = useState(now?.min?.toString() ?? '');
  const [max, setMax] = useState(now?.max?.toString() ?? '');
  const read = (text: string) => (text.trim() === '' || !Number.isFinite(Number(text)) ? undefined : Number(text));
  return (
    <>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onChange({ kind: 'number', min: read(min), max: read(max) });
          close();
        }}
      >
        <label className="text-xs">From<input type="number" step="any" value={min} onChange={(e) => setMin(e.target.value)} className={field} /></label>
        <label className="text-xs">To<input type="number" step="any" value={max} onChange={(e) => setMax(e.target.value)} className={field} /></label>
        <button type="submit" className="rounded-lg bg-info-600 hover:bg-info-700 px-3 py-1.5 text-xs font-semibold text-on-color">OK</button>
      </form>
      {(['highest', 'lowest'] as const).map((direction) => (
        <div key={direction}>
          <p className="mb-1 text-xs text-ink-500">{direction === 'highest' ? 'Highest' : 'Lowest'}</p>
          <div className="grid grid-cols-4 gap-1.5">
            {[10, 25, 50, 100].map((count) => (
              <button
                key={count}
                type="button"
                aria-label={`${direction === 'highest' ? 'Highest' : 'Lowest'} ${count}`}
                className={`${option(filter?.kind === 'top' && filter.direction === direction && filter.count === count)} text-center`}
                onClick={() => { onChange({ kind: 'top', direction, count }); close(); }}
              >
                {count}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function DateFilter({ filter, onChange, close }: Part) {
  const own = filter?.kind === 'date' && !('preset' in filter) ? filter : undefined;
  const [from, setFrom] = useState(own?.from ?? '');
  const [to, setTo] = useState(own?.to ?? '');
  const wrong = from !== '' && to !== '' && from > to;
  return (
    <>
      {['Quick', 'Month', 'Year'].map((group) => (
        <div key={group}>
          <p className="mb-1 text-xs text-ink-500">{group}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {DATE_PRESETS.filter((p) => p.group === group).map((p) => (
              <button
                key={p.id}
                type="button"
                className={option(filter?.kind === 'date' && 'preset' in filter && filter.preset === p.id)}
                onClick={() => { onChange({ kind: 'date', preset: p.id }); close(); }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (wrong) return;
          onChange({ kind: 'date', from: from || undefined, to: to || undefined });
          close();
        }}
      >
        <div className="grid grid-cols-2 gap-1.5">
          <label className="text-xs">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
          <label className="text-xs">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
        </div>
        {wrong && <p role="alert" className="text-xs text-danger-400">From is after To.</p>}
        <button type="submit" disabled={wrong} className="w-full rounded-lg bg-info-600 hover:bg-info-700 px-3 py-1.5 text-xs font-semibold text-on-color disabled:opacity-50">Use these dates</button>
      </form>
    </>
  );
}

function ChoiceFilter<T>({ column, rows, filter, onChange, choices: fromServer }: Props<T>) {
  const [search, setSearch] = useState('');
  const choices = fromServer ?? choicesOf(rows, column);
  const chosen = filter?.kind === 'choice' ? filter.values : [];
  const shown = choices.filter((c) => c.value.toLowerCase().includes(search.trim().toLowerCase()));
  const toggle = (value: string) => {
    const values = chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value];
    onChange(values.length > 0 ? { kind: 'choice', values } : undefined);
  };
  return (
    <>
      {choices.length > 8 && <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find" aria-label={`Find a value of ${column.header}`} className={field} />}
      <div className="max-h-56 overflow-auto">
        {shown.map((c) => (
          <label key={c.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs hover:bg-fg/5">
            <input type="checkbox" checked={chosen.includes(c.value)} onChange={() => toggle(c.value)} />
            <span className="min-w-0 flex-1 break-words">{c.value}</span>
            <span className="text-ink-500">{c.count}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="px-1 text-xs text-ink-500">Nothing found</p>}
      </div>
    </>
  );
}
