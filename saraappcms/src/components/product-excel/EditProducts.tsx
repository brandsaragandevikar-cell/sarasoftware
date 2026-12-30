import { useState, type ReactNode } from 'react';
import { CheckCircle2, Download, Search } from 'lucide-react';
import { exportToExcel } from '../../utils/excel';
import { ApiError, linkButton, useImportApi } from './importApi';
import { BigButton, ErrorBox, FilePicker, Stat } from './shared';
import { indiaDay } from '../../utils/date';
import { askConfirm } from '../../store/askStore';

interface EditRow {
  row: number;
  sku: string;
  name: string;
  action: 'create' | 'update' | 'delete' | 'error';
  errors: string[];
  warnings: string[];
  changes: Array<{ key: string; label: string; from: string; to: string }>;
}
interface Preview {
  check: string;
  products_now: number;
  summary: { rows: number; create: number; update: number; unchanged: number; delete: number; invalid: number };
  unknown_columns: string[];
  unmatched_images: string[];
  /** About the file as a whole, e.g. sub-item lines without their product */
  notes?: string[];
  rows: EditRow[];
}
interface Result {
  replaced: number;
  added: number;
  deleted: number;
  kept: number;
  products_before: number;
  products_now: number;
  problems: Array<{ sku: string; errors: string[] }>;
}

/** Rows shown at first; "all" buttons always mean every row, also those not shown yet */
const PAGE = 100;
const ACTION = { create: 'New', update: 'Changed', delete: 'Delete', error: 'Error' };

/** Download all products, change the Excel, upload it, then choose for each product what to do. */
export function EditProducts({ onSaved }: { onSaved: () => void }) {
  const api = useImportApi<'download' | 'check' | 'save'>();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [replace, setReplace] = useState<Set<number>>(new Set());
  const [add, setAdd] = useState<Set<number>>(new Set());
  const [remove, setRemove] = useState<Set<number>>(new Set());

  const of = (action: EditRow['action']) => preview?.rows.filter((r) => r.action === action) ?? [];
  const [updates, creates, deletes, errors] = [of('update'), of('create'), of('delete'), of('error')];
  const chosen = replace.size + add.size + remove.size;

  const chooseFile = (next: File) => {
    setFile(next);
    setPreview(null);
    setResult(null);
    api.setError(null);
  };

  const check = () =>
    api.run('check', async () => {
      setResult(null);
      setPreview(null);
      const next = await api.sendFile<Preview>('/edit/preview', file!, {});
      setPreview(next);
      // Nothing is replaced or deleted until it is chosen here
      setReplace(new Set());
      setRemove(new Set());
      setAdd(new Set(next.rows.filter((r) => r.action === 'create').map((r) => r.row)));
    });

  const save = async () => {
    if (remove.size > 0) {
      const skus = deletes.filter((r) => remove.has(r.row)).map((r) => r.sku);
      const names = skus.slice(0, 10).join(', ') + (skus.length > 10 ? ` and ${skus.length - 10} more` : '');
      const text = `${names}\n\nThey disappear from the website, the app and the CMS.`;
      if (!(await askConfirm({ title: `Delete ${skus.length} ${skus.length === 1 ? 'product' : 'products'}?`, text, yes: 'Delete', danger: true }))) return;
    }
    void api.run('save', async () => {
      try {
        const choices = JSON.stringify({ replace: [...replace], add: [...add], remove: [...remove] });
        setResult(await api.sendFile<Result>('/edit', file!, { check: preview!.check, choices }));
        setPreview(null);
        setFile(null);
        onSaved();
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) setPreview(null); // the check is no longer true
        throw err;
      }
    });
  };

  const downloadProblems = () =>
    exportToExcel(
      'excel-errors-and-warnings.xlsx',
      'Problems',
      ['Excel row', 'SKU', 'Name', 'Type', 'Errors', 'Warnings'],
      preview!.rows.filter((r) => r.errors.length + r.warnings.length > 0).map((r) => [r.row, r.sku, r.name, ACTION[r.action], r.errors.join('; '), r.warnings.join('; ')]),
    );

  const downloadDifferences = () =>
    exportToExcel(
      'product-differences.xlsx',
      'Differences',
      ['Excel row', 'SKU', 'Name', 'Detail', 'CMS now', 'Your Excel'],
      updates.flatMap((r) => r.changes.map((c) => [r.row, r.sku, r.name, c.label, c.from, c.to])),
    );

  return (
    <div className="space-y-6">
      <ol className="space-y-4 text-sm text-ink-300">
        <li className="flex flex-wrap items-center gap-3">
          <span>1. Download the Excel with all products, or choose products with Download on the Products page.</span>
          <button
            type="button"
            className={linkButton}
            disabled={api.busy !== null}
            onClick={() => void api.run('download', () => api.download('/export', `all-products-${indiaDay()}.xlsx`))}
          >
            <Download className="w-4 h-4" /> {api.busy === 'download' ? 'Preparing...' : 'Download all products'}
          </button>
        </li>
        <li>
          2. Change it in Excel. An empty cell keeps the old value, <b>CLEAR</b> makes a value empty, and <b>DELETE</b> in the column Action deletes the product.
          Taking a row out deletes nothing. Spring, stones and diamonds are on the second sheet, Sub-items.
        </li>
        <li>3. Upload it here and check the differences. Nothing is saved until you press Submit.</li>
      </ol>

      <FilePicker file={file} onChoose={chooseFile} accept=".xlsx,.xls,.csv,.zip" hint="Excel, or a ZIP with the Excel and new photos" disabled={api.busy !== null} />
      <BigButton tone="info" busy={api.busy === 'check'} disabled={!file || api.busy !== null} onClick={() => void check()} icon={<Search className="w-5 h-5" />}>
        {api.busy === 'check' ? 'Checking...' : 'Check File'}
      </BigButton>
      <ErrorBox message={api.error} />

      {preview && (
        <section aria-label="Check result" className="rounded-2xl border border-fg/10 bg-surface p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <Stat label="In the file" value={preview.summary.rows} />
            <Stat label="Overlapping, changed" value={preview.summary.update} />
            <Stat label="No change" value={preview.summary.unchanged} />
            <Stat label="New" value={preview.summary.create} />
            <Stat label="Delete" value={preview.summary.delete} />
            <Stat label="Errors" value={preview.summary.invalid} danger={preview.summary.invalid > 0} />
          </div>

          {preview.rows.length === 0 && <p className="text-sm text-ink-300">This file has no differences. There is nothing to save.</p>}
          {preview.unknown_columns.length > 0 && <p className="text-sm text-ink-500">Columns that are not used: {preview.unknown_columns.join(', ')}</p>}
          {preview.unmatched_images.length > 0 && <p className="text-sm text-warning-400">Photos without a product in this file: {preview.unmatched_images.slice(0, 10).join(', ')}</p>}
          {preview.notes?.map((note) => <p key={note} className="text-sm text-warning-400">{note}</p>)}
          {preview.rows.some((r) => r.errors.length + r.warnings.length > 0) && (
            <button type="button" className={linkButton} onClick={downloadProblems}>
              <Download className="w-4 h-4" /> Download errors and warnings
            </button>
          )}

          <RowList title="Rows with errors" help="These rows are not saved. Correct them in Excel and upload the file again." rows={errors} />
          <RowList
            title="Overlapping products"
            help="Choose Replace to take the values from your Excel. Keep existing changes nothing."
            rows={updates}
            actions={
              <>
                <button type="button" className={linkButton} onClick={downloadDifferences}><Download className="w-4 h-4" /> Download differences</button>
                <button type="button" className={linkButton} onClick={() => setReplace(new Set(updates.map((r) => r.row)))}>Replace all {updates.length}</button>
                <button type="button" className={linkButton} onClick={() => setReplace(new Set())}>Keep all existing</button>
              </>
            }
            choice={(r) => (
              <div role="radiogroup" aria-label={`Choice for ${r.sku}`} className="flex rounded-lg border border-fg/10 overflow-hidden text-xs font-medium shrink-0">
                {([false, true] as const).map((yes) => (
                  <button
                    key={String(yes)}
                    type="button"
                    role="radio"
                    aria-checked={replace.has(r.row) === yes}
                    onClick={() => setReplace(change(replace, r.row, yes))}
                    className={`px-3 py-1.5 transition ${replace.has(r.row) === yes ? (yes ? 'bg-info-600 text-on-color' : 'bg-fg/15 text-heading') : 'text-ink-500 hover:bg-fg/5'}`}
                  >
                    {yes ? 'Replace' : 'Keep existing'}
                  </button>
                ))}
              </div>
            )}
          />
          <RowList
            title="New products"
            rows={creates}
            actions={
              <Tick label={`Add all ${creates.length}`} checked={add.size === creates.length} onChange={(yes) => setAdd(new Set(yes ? creates.map((r) => r.row) : []))} />
            }
            choice={(r) => <Tick label="Add" name={`Add ${r.sku}`} checked={add.has(r.row)} onChange={(yes) => setAdd(change(add, r.row, yes))} />}
          />
          <RowList
            title="Products to delete"
            help="Tick the products that should really be deleted."
            rows={deletes}
            actions={
              <Tick label={`Delete all ${deletes.length}`} checked={remove.size === deletes.length} onChange={(yes) => setRemove(new Set(yes ? deletes.map((r) => r.row) : []))} />
            }
            choice={(r) => <Tick label="Delete" name={`Delete ${r.sku}`} checked={remove.has(r.row)} onChange={(yes) => setRemove(change(remove, r.row, yes))} />}
          />

          {updates.length + creates.length + deletes.length > 0 && (
            <BigButton tone="success" busy={api.busy === 'save'} disabled={chosen === 0 || api.busy !== null} onClick={() => void save()}>
              {api.busy === 'save' ? 'Saving...' : `Submit: ${replace.size} replace, ${add.size} add, ${remove.size} delete`}
            </BigButton>
          )}
        </section>
      )}

      {result && (
        <div role="status" className="bg-success-500/10 border border-success-500/20 rounded-xl p-4 space-y-3">
          <p className="flex items-center gap-3 font-medium text-success-400">
            <CheckCircle2 className="w-5 h-5" /> Saved. Products before: {result.products_before}, now: {result.products_now}.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Replaced" value={result.replaced} />
            <Stat label="Added" value={result.added} />
            <Stat label="Deleted" value={result.deleted} />
            <Stat label="Kept" value={result.kept} />
          </div>
          {result.problems.map((p) => (
            <p key={p.sku} className="text-sm text-warning-400">{p.sku}: {p.errors.join('; ')}</p>
          ))}
          <p className="text-sm text-ink-400">Download the Excel again before your next change, so it has the new values.</p>
        </div>
      )}
    </div>
  );
}

function change(set: Set<number>, row: number, yes: boolean) {
  const next = new Set(set);
  if (yes) next.add(row);
  else next.delete(row);
  return next;
}

function Tick({ label, name, checked, onChange }: { label: string; name?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-300 cursor-pointer shrink-0">
      <input type="checkbox" aria-label={name ?? label} checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
}

const value = (text: string) => (text === '' ? <i className="text-ink-500">(empty)</i> : text);

function RowList({ title, help, rows, actions, choice }: { title: string; help?: string; rows: EditRow[]; actions?: ReactNode; choice?: (row: EditRow) => ReactNode }) {
  const [shown, setShown] = useState(PAGE);
  const [search, setSearch] = useState('');
  if (rows.length === 0) return null;
  const term = search.trim().toLowerCase();
  const found = term ? rows.filter((r) => `${r.sku} ${r.name}`.toLowerCase().includes(term)) : rows;

  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-heading">{title} ({rows.length})</h3>
          {help && <p className="text-xs text-ink-500 mt-0.5">{help}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {rows.length > 10 && (
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find SKU or name"
              aria-label={`Find in ${title}`}
              className="bg-canvas border border-fg/10 rounded-lg px-3 py-2 text-sm text-heading"
            />
          )}
          {actions}
        </div>
      </div>
      <ul className="rounded-xl border border-fg/10 divide-y divide-fg/5 max-h-[32rem] overflow-auto">
        {found.slice(0, shown).map((r) => (
          <li key={r.row} className="p-3 space-y-2">
            <div className="flex items-start justify-between gap-4">
              <p className="text-sm min-w-0">
                <span className="font-mono text-heading">{r.sku || '-'}</span> <span className="text-ink-300">{r.name}</span>{' '}
                <span className="text-xs text-ink-500">row {r.row}</span>
              </p>
              {choice?.(r)}
            </div>
            {r.changes.length > 0 && (
              <table className="w-full text-sm table-fixed">
                <tbody>
                  {r.changes.map((c) => (
                    <tr key={c.key} className="align-top">
                      <th scope="row" className="w-44 text-left font-normal text-ink-500 pr-3 py-0.5">{c.label}</th>
                      <td className="text-ink-400 pr-3 py-0.5"><div className="max-h-24 overflow-auto break-words whitespace-pre-wrap">{value(c.from)}</div></td>
                      <td className="w-6 text-ink-500" aria-label="changes to">→</td>
                      <td className="text-heading py-0.5"><div className="max-h-24 overflow-auto break-words whitespace-pre-wrap">{value(c.to)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {r.errors.map((m) => <p key={m} className="text-sm text-danger-400">{m}</p>)}
            {r.warnings.map((m) => <p key={m} className="text-sm text-warning-400">{m}</p>)}
          </li>
        ))}
        {found.length === 0 && <li className="p-3 text-sm text-ink-500">Nothing found</li>}
      </ul>
      {found.length > shown && (
        <button type="button" className={linkButton} onClick={() => setShown(shown + PAGE * 4)}>
          Show more (showing {shown} of {found.length})
        </button>
      )}
    </section>
  );
}
