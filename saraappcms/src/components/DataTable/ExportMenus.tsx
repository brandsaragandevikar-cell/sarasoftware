import { useState } from 'react';
import { Check, Copy, Download, Printer } from 'lucide-react';
import { download, toClipboard, type DownloadFormat } from './exportData.ts';
import { Popover } from './Popover';
import { printTable } from './printTable.ts';
import type { Column } from './types.ts';

type Scope = 'selected' | 'found' | 'page' | 'all';
export interface ExportSource<T> {
  name: string;
  title: string;
  rows: Record<Scope, T[]>;
  /** Columns in the order of the screen; hidden ones only in `all` */
  columns: { visible: Column<T>[]; all: Column<T>[] };
  filters: string[];
  disabled: boolean;
  /** Server lists: how many rows each choice has, when `rows` does not hold them */
  counts?: Partial<Record<Scope, number>>;
  /** Server lists: the rows of "All pages (rows found)", fetched when they are needed */
  loadFound?: () => Promise<T[]>;
  /** Makes the Excel itself, from the chosen rows, instead of the table's columns */
  excel?: (rows: T[]) => Promise<void>;
}

const countOf = <T,>(source: ExportSource<T>, scope: Scope) => source.counts?.[scope] ?? source.rows[scope].length;
const rowsOf = <T,>(source: ExportSource<T>, scope: Scope): Promise<T[]> =>
  scope === 'found' && source.loadFound ? source.loadFound() : Promise.resolve(source.rows[scope]);

const LABELS: Record<Scope, string> = { selected: 'Selected rows', found: 'All pages (rows found)', page: 'Current page', all: 'Whole table, without filters' };
const menuButton = 'flex items-center gap-2 px-3 py-2 bg-surface-3 text-heading border border-fg/10 rounded-lg text-sm font-medium transition hover:bg-fg/10 disabled:opacity-50';

function ScopeChoice<T>({ source, scopes, value, onChange }: { source: ExportSource<T>; scopes: Scope[]; value: Scope; onChange: (scope: Scope) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs text-ink-500">Rows</legend>
      {scopes.map((scope) => (
        <label key={scope} className={`flex items-center gap-2 py-1 ${countOf(source, scope) === 0 ? 'opacity-40' : 'cursor-pointer'}`}>
          <input type="radio" checked={value === scope} disabled={countOf(source, scope) === 0} onChange={() => onChange(scope)} />
          <span className="flex-1">{LABELS[scope]}</span>
          <span className="text-xs text-ink-500">{countOf(source, scope).toLocaleString('en-IN')}</span>
        </label>
      ))}
    </fieldset>
  );
}

function DownloadPanel<T>({ source, close }: { source: ExportSource<T>; close: () => void }) {
  const [scope, setScope] = useState<Scope>(source.rows.selected.length > 0 ? 'selected' : 'found');
  const [allColumns, setAllColumns] = useState(false);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const columns = allColumns ? source.columns.all : source.columns.visible;
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const empty = countOf(source, scope) === 0;
  const save = async (format: DownloadFormat) => {
    setBusy(format);
    setProblem(null);
    try {
      const rows = await rowsOf(source, scope);
      if (format === 'xlsx' && source.excel) await source.excel(rows);
      else download(format, source.name, source.title, columns, rows);
      close();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Could not download');
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => {
    setProblem(null);
    try {
      await navigator.clipboard.writeText(toClipboard(columns, await rowsOf(source, scope)));
      setCopied('yes');
    } catch (err) {
      if (err instanceof Error && !(err instanceof DOMException)) setProblem(err.message);
      else setCopied('failed');
    }
  };
  return (
    <div className="space-y-3">
      <ScopeChoice source={source} scopes={['selected', 'found', 'page', 'all']} value={scope} onChange={setScope} />
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={allColumns} onChange={(e) => setAllColumns(e.target.checked)} /> Also hidden columns
      </label>
      <div className="grid gap-1.5">
        {([['xlsx', 'Excel (.xlsx)'], ['csv', 'CSV'], ['json', 'JSON']] as const).map(([format, label]) => (
          <button key={format} type="button" disabled={empty || busy !== null} onClick={() => void save(format)} className={menuButton}>
            <Download className="w-4 h-4" /> {label}
          </button>
        ))}
        <button type="button" disabled={empty || busy !== null} onClick={() => void copy()} className={menuButton}>
          {copied === 'yes' ? <Check className="w-4 h-4 text-success-400" /> : <Copy className="w-4 h-4" />} {copied === 'yes' ? 'Copied' : 'Copy'}
        </button>
      </div>
      {source.excel && <p className="text-xs text-ink-500">Excel has every detail of these products and can be uploaded again with Excel Upload.</p>}
      {copied === 'failed' && <p role="alert" className="text-xs text-danger-400">The browser did not allow copying.</p>}
      {busy && <p role="status" className="text-xs text-ink-400">{busy === 'xlsx' && source.excel ? 'Making the Excel…' : 'Getting all the rows from the server…'}</p>}
      {problem && <p role="alert" className="text-xs text-danger-400">{problem}</p>}
      <p className="text-xs text-ink-500">For a PDF use Print, then "Save as PDF".</p>
    </div>
  );
}

function PrintPanel<T>({ source, close }: { source: ExportSource<T>; close: () => void }) {
  const [scope, setScope] = useState<Scope>(source.rows.selected.length > 0 ? 'selected' : 'page');
  const [landscape, setLandscape] = useState(source.columns.visible.length > 6);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = countOf(source, scope);
  return (
    <div className="space-y-3">
      <ScopeChoice source={source} scopes={['page', 'found', 'selected']} value={scope} onChange={setScope} />
      <fieldset className="flex gap-4">
        <legend className="mb-1 text-xs text-ink-500">Paper</legend>
        {[false, true].map((wide) => (
          <label key={String(wide)} className="flex cursor-pointer items-center gap-2">
            <input type="radio" checked={landscape === wide} onChange={() => setLandscape(wide)} /> {wide ? 'Landscape' : 'Portrait'}
          </label>
        ))}
      </fieldset>
      {shown > 1000 && <p className="text-xs text-warning-400">{shown.toLocaleString('en-IN')} rows need many sheets of paper.</p>}
      {problem && <p role="alert" className="text-xs text-danger-400">{problem}</p>}
      <button
        type="button"
        disabled={shown === 0 || busy}
        onClick={async () => {
          setBusy(true);
          setProblem(null);
          try {
            const rows = await rowsOf(source, scope);
            close();
            printTable({ title: source.title, columns: source.columns.visible, rows, landscape, filters: source.filters });
          } catch (err) {
            setProblem(err instanceof Error ? err.message : 'Could not print');
          } finally {
            setBusy(false);
          }
        }}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-info-600 px-3 py-2 font-semibold text-on-color hover:bg-info-700 disabled:opacity-50"
      >
        <Printer className="w-4 h-4" /> Print or save as PDF
      </button>
    </div>
  );
}

export function ExportMenus<T>({ source }: { source: ExportSource<T> }) {
  return (
    <>
      <Popover label="Print" disabled={source.disabled} button={<><Printer className="w-4 h-4" /> Print</>} className={menuButton} panelClassName="w-72">
        {(close) => <PrintPanel source={source} close={close} />}
      </Popover>
      <Popover label="Download" disabled={source.disabled} button={<><Download className="w-4 h-4" /> Download</>} className={menuButton} panelClassName="w-72">
        {(close) => <DownloadPanel source={source} close={close} />}
      </Popover>
    </>
  );
}
