import { useState } from 'react';
import { CheckCircle2, Download, Search } from 'lucide-react';
import { exportToExcel } from '../../utils/excel';
import { linkButton, useImportApi } from './importApi';
import { BigButton, ErrorBox, FilePicker, Stat } from './shared';

type RowAction = 'create' | 'update' | 'skip' | 'error';
interface PreviewRow {
  row: number;
  sku: string;
  name: string;
  action: RowAction;
  errors: string[];
  warnings: string[];
}
interface Preview {
  total: number;
  to_create: number;
  to_skip: number;
  invalid: number;
  products_now: number;
  unknown_columns: string[];
  rows: PreviewRow[];
  images: { products: number; files: number; unmatched: string[] };
}
interface ImportResult {
  status: string;
  success_count: number;
  skipped_count: number;
  error_count: number;
}

const ACTIONS: Record<RowAction, { label: string; className: string }> = {
  create: { label: 'New', className: 'bg-success-500/15 text-success-400' },
  update: { label: 'Update', className: 'bg-info-500/15 text-info-400' },
  skip: { label: 'Already exists', className: 'bg-fg/10 text-ink-400' },
  error: { label: 'Error', className: 'bg-danger-500/15 text-danger-400' },
};
const SHOWN_ROWS = 200;

/** Adds new products from the sample Excel. Products that already exist are never changed here. */
export function AddProducts({ onSaved }: { onSaved: () => void }) {
  const api = useImportApi<'template' | 'check' | 'save'>();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<(ImportResult & { before: number; added: number }) | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  /** Only for a ZIP with nothing but photos */
  const [replacePhotos, setReplacePhotos] = useState(false);

  const photosOnly = preview !== null && preview.rows.length === 0;
  const problems = preview?.rows.filter((r) => r.errors.length > 0 || r.warnings.length > 0) ?? [];
  const rows = onlyProblems ? problems : (preview?.rows ?? []);

  const chooseFile = (next: File) => {
    setFile(next);
    setPreview(null);
    setResult(null);
    setReplacePhotos(false);
    api.setError(null);
  };
  // With an Excel in the file this is always "skip": existing products stay as they are
  const check = (photos: boolean) =>
    api.run('check', async () => {
      setResult(null);
      let next = await api.sendFile<Preview>('/preview', file!, { duplicates: 'skip' });
      const replaces = photos && next.rows.length === 0;
      if (replaces) next = await api.sendFile<Preview>('/preview', file!, { duplicates: 'update' });
      setReplacePhotos(replaces);
      setPreview(next);
      setOnlyProblems(next.invalid > 0);
    });
  const save = () =>
    api.run('save', async () => {
      const saved = await api.sendFile<ImportResult>('', file!, {
        duplicates: photosOnly && replacePhotos ? 'update' : 'skip',
        ...(preview!.invalid > 0 ? { skip_invalid: 'true' } : {}),
      });
      setResult({ ...saved, before: preview!.products_now, added: photosOnly ? 0 : saved.success_count });
      setPreview(null);
      setFile(null);
      onSaved();
    });

  const downloadProblems = () =>
    exportToExcel(
      'import-problems.xlsx',
      'Problems',
      ['Row', 'SKU', 'Name', 'Errors', 'Warnings'],
      problems.map((r) => [r.row, r.sku, r.name, r.errors.join('; '), r.warnings.join('; ')]),
    );

  return (
    <div className="space-y-6">
      <ol className="space-y-4 text-sm text-ink-300">
        <li className="flex flex-wrap items-center gap-3">
          <span>1. Download the sample Excel.</span>
          <button type="button" className={linkButton} disabled={api.busy !== null} onClick={() => void api.run('template', () => api.download('/template', 'new-products-sample.xlsx'))}>
            <Download className="w-4 h-4" /> {api.busy === 'template' ? 'Preparing...' : 'Download sample Excel'}
          </button>
        </li>
        <li>2. Fill in your new products. For photos, put the Excel and the photos in one ZIP and name each photo by SKU, for example GDR-39_1.jpg.</li>
        <li>3. Upload it here and check it. If an SKU already exists, that product is not changed.</li>
      </ol>

      <FilePicker file={file} onChoose={chooseFile} accept=".csv,.xlsx,.xls,.zip" hint="Excel, CSV, or a ZIP with photos" disabled={api.busy !== null} />
      <BigButton tone="info" busy={api.busy === 'check'} disabled={!file || api.busy !== null} onClick={() => void check(false)} icon={<Search className="w-5 h-5" />}>
        {api.busy === 'check' ? 'Checking...' : 'Check File'}
      </BigButton>
      <ErrorBox message={api.error} />

      {preview && (
        <section aria-label="Check result" className="rounded-2xl border border-fg/10 bg-surface p-6 space-y-5">
          {!photosOnly && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Stat label="In the file" value={preview.total} />
                <Stat label="New" value={preview.to_create} />
                <Stat label="Already exists" value={preview.to_skip} />
                <Stat label="Errors" value={preview.invalid} danger={preview.invalid > 0} />
              </div>
              <p className="text-sm text-ink-300">
                Products now: <b>{preview.products_now}</b>. After this upload: <b>{preview.products_now + preview.to_create}</b>.
              </p>
            </>
          )}
          {photosOnly && (
            <label className="flex items-center gap-2 text-sm text-ink-300 cursor-pointer">
              <input type="checkbox" checked={replacePhotos} disabled={api.busy !== null} onChange={(e) => void check(e.target.checked)} />
              Also replace the photos of products that already have photos
            </label>
          )}
          {(photosOnly || preview.images.files > 0) && (
            <p className="text-sm text-ink-400">{preview.images.files} photo(s) for {preview.images.products} product(s).</p>
          )}
          {preview.images.unmatched.length > 0 && (
            <p className="text-sm text-warning-400">
              {photosOnly ? 'Not used (no product with this SKU, or it already has photos)' : 'Photos not used (no new product with this SKU)'}: {preview.images.unmatched.slice(0, 10).join(', ')}
              {preview.images.unmatched.length > 10 && ` and ${preview.images.unmatched.length - 10} more`}
            </p>
          )}
          {preview.unknown_columns.length > 0 && <p className="text-sm text-ink-500">Columns that are stored but not shown to customers: {preview.unknown_columns.join(', ')}</p>}

          {preview.rows.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm text-ink-400 cursor-pointer">
                  <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
                  Only rows with errors or warnings ({problems.length})
                </label>
                {problems.length > 0 && (
                  <button type="button" onClick={downloadProblems} className={linkButton}>
                    <Download className="w-4 h-4" /> Download problems
                  </button>
                )}
              </div>
              <div className="max-h-96 overflow-auto rounded-xl border border-fg/10">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-surface-2 text-left text-xs uppercase text-ink-500">
                    <tr>
                      {['Excel row', 'SKU', 'Name', 'Result', 'Details'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, SHOWN_ROWS).map((r) => (
                      <tr key={r.row} className="border-t border-fg/5 align-top">
                        <td className="px-3 py-2 text-ink-400">{r.row}</td>
                        <td className="px-3 py-2 font-mono text-heading">{r.sku || '-'}</td>
                        <td className="px-3 py-2 text-ink-300">{r.name || '-'}</td>
                        <td className="px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ACTIONS[r.action].className}`}>{ACTIONS[r.action].label}</span>
                        </td>
                        <td className="px-3 py-2">
                          {r.errors.map((m) => <p key={m} className="text-danger-400">{m}</p>)}
                          {r.warnings.map((m) => <p key={m} className="text-warning-400">{m}</p>)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > SHOWN_ROWS && <p className="text-xs text-ink-500">Showing the first {SHOWN_ROWS} of {rows.length} rows.</p>}
            </>
          )}

          <BigButton tone="success" busy={api.busy === 'save'} disabled={(photosOnly ? preview.images.products : preview.to_create) === 0 || api.busy !== null} onClick={() => void save()}>
            {api.busy === 'save'
              ? 'Saving...'
              : photosOnly
                ? `Save photos for ${preview.images.products} product(s)`
                : `Add ${preview.to_create} new product(s)${preview.invalid > 0 ? ` and leave out ${preview.invalid} with errors` : ''}`}
          </BigButton>
        </section>
      )}

      {result && (
        <div role="status" className="bg-success-500/10 border border-success-500/20 rounded-xl p-4 space-y-3">
          <p className="flex items-center gap-3 font-medium text-success-400">
            <CheckCircle2 className="w-5 h-5" />
            {result.added > 0 ? `Saved. ${result.before} + ${result.added} = ${result.before + result.added} products.` : 'Photos saved.'}
          </p>
          {(result.skipped_count > 0 || result.error_count > 0) && (
            <p className="text-sm text-ink-400">Already existed, not changed: {result.skipped_count}. Left out because of errors: {result.error_count}.</p>
          )}
        </div>
      )}
    </div>
  );
}
