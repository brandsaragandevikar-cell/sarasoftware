import { useRef, useState } from 'react';
import { UploadCloud, FileType, CheckCircle2, AlertTriangle, Loader2, Download, X, Search } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../utils/api';
import { exportToExcel } from '../utils/excel';

type DuplicatePolicy = 'update' | 'skip' | 'reject';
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
  to_update: number;
  to_skip: number;
  invalid: number;
  unknown_columns: string[];
  rows: PreviewRow[];
  images: { products: number; files: number; unmatched: string[] };
}
interface ImportResult {
  status: string;
  total_records: number;
  success_count: number;
  skipped_count: number;
  error_count: number;
}

const POLICIES: { value: DuplicatePolicy; label: string; help: string }[] = [
  { value: 'skip', label: 'Skip them', help: 'Existing products stay exactly as they are.' },
  { value: 'update', label: 'Update them', help: 'Filled-in cells replace the old values. Empty cells change nothing. Photos are replaced only by photos in a ZIP.' },
  { value: 'reject', label: 'Report as errors', help: 'Use this when every product in the file should be new.' },
];
const ACTIONS: Record<RowAction, { label: string; className: string }> = {
  create: { label: 'New', className: 'bg-success-500/15 text-success-400' },
  update: { label: 'Update', className: 'bg-info-500/15 text-info-400' },
  skip: { label: 'Skip', className: 'bg-fg/10 text-ink-400' },
  error: { label: 'Error', className: 'bg-danger-500/15 text-danger-400' },
};
const SHOWN_ROWS = 200;

/** Product import: choose a file and what to do with existing products, check it, then import. */
export function ProductUploader() {
  const { token } = useAuthStore();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [policy, setPolicy] = useState<DuplicatePolicy | ''>('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [busy, setBusy] = useState<'preview' | 'import' | 'template' | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** A new file or rule makes the last check worthless. */
  const reset = () => {
    setPreview(null);
    setResult(null);
    setError(null);
  };
  const chooseFile = (next: File | undefined) => {
    if (!next) return;
    setFile(next);
    reset();
  };

  const send = async <T,>(path: string, extra: Record<string, string> = {}): Promise<T> => {
    const form = new FormData();
    form.append('file', file!);
    form.append('duplicates', policy);
    Object.entries(extra).forEach(([k, v]) => form.append(k, v));
    const response = await fetch(`${API_BASE}/admin/products/import${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const json = await response.json().catch(() => null);
    if (!response.ok) throw new Error(json?.message || 'The file could not be sent');
    return (json.data ?? json) as T;
  };

  const run = async (step: 'preview' | 'import' | 'template', work: () => Promise<void>) => {
    setBusy(step);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setBusy(null);
    }
  };

  const downloadTemplate = () =>
    run('template', async () => {
      const response = await fetch(`${API_BASE}/admin/products/import/template`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('The template could not be downloaded');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'product-import-template.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });

  const check = () =>
    run('preview', async () => {
      setResult(null);
      const next = await send<Preview>('/preview');
      setPreview(next);
      setOnlyProblems(next.invalid > 0);
    });

  const importFile = () =>
    run('import', async () => {
      setResult(await send<ImportResult>('', preview!.invalid > 0 ? { skip_invalid: 'true' } : {}));
      setPreview(null);
    });

  const exportProblems = () =>
    exportToExcel(
      'import-problems.xlsx',
      'Problems',
      ['Row', 'SKU', 'Name', 'Errors', 'Warnings'],
      problems.map((r) => [r.row, r.sku, r.name, r.errors.join('; '), r.warnings.join('; ')]),
    );

  const problems = preview?.rows.filter((r) => r.errors.length > 0 || r.warnings.length > 0) ?? [];
  const rows = onlyProblems ? problems : (preview?.rows ?? []);
  const writes = preview ? preview.to_create + preview.to_update : 0;
  const canImport = preview !== null && (writes > 0 || preview.images.products > 0);

  return (
    <div className="w-full bg-surface-2/80 backdrop-blur-xl border border-fg/10 rounded-3xl p-8 shadow-2xl transition-all duration-300 relative mt-12">
      <div className="mb-8 flex justify-between items-start">
        <div>
          <h2 className="text-[20px] font-semibold bg-gradient-to-r from-info-400 to-info-500 bg-clip-text text-transparent">Import Products</h2>
          <p className="text-ink-400 mt-2">
            Fill in the template, check the file, then import it. Nothing is saved until you press Import. Put photos in a ZIP with the sheet, named by SKU
            (for example GDR-39_1.jpg).
          </p>
        </div>
        <div className="flex items-center space-x-3 ml-4 shrink-0">
          <button
            type="button"
            onClick={() => void downloadTemplate()}
            disabled={busy !== null}
            className="flex items-center space-x-2 text-sm text-info-400 hover:text-info-300 bg-info-500/10 px-4 py-2 rounded-lg border border-info-500/20 transition disabled:opacity-50"
          >
            {busy === 'template' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>Download Template</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="p-2 text-ink-400 hover:text-heading bg-fg/5 hover:bg-fg/10 border border-fg/10 rounded-lg transition"
            title="Close and return to products"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="space-y-6">
        <div
          className={`relative border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
            file ? 'border-info-500 bg-info-500/5' : 'border-fg/20 hover:border-info-400 hover:bg-fg/5'
          }`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            chooseFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              chooseFile(e.target.files?.[0]);
              e.target.value = ''; // the same file can be chosen again after it was corrected
            }}
            accept=".csv, .xlsx, .xls, .zip"
            className="hidden"
          />
          <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${file ? 'bg-info-500/20' : 'bg-fg/5'}`}>
            {file ? <FileType className="w-8 h-8 text-info-400" /> : <UploadCloud className="w-8 h-8 text-ink-400" />}
          </div>
          <p className="text-lg font-medium text-ink-300">{file ? file.name : 'Click to browse or drag and drop'}</p>
          <p className="text-sm text-ink-500 mt-1">
            {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : 'Supports .ZIP (with images), .XLSX, and .CSV files'}
          </p>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink-400 mb-2">If a product (SKU) already exists *</legend>
          <div className="grid gap-3 md:grid-cols-3">
            {POLICIES.map((p) => (
              <label
                key={p.value}
                className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${
                  policy === p.value ? 'border-info-500 bg-info-500/5' : 'border-fg/10 bg-canvas hover:bg-fg/5'
                }`}
              >
                <input
                  type="radio"
                  name="duplicates"
                  value={p.value}
                  checked={policy === p.value}
                  onChange={() => {
                    setPolicy(p.value);
                    reset();
                  }}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium text-heading">{p.label}</span>
                  <span className="block text-xs text-ink-500 mt-1">{p.help}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <button
          type="button"
          onClick={() => void check()}
          disabled={!file || !policy || !token || busy !== null}
          className="w-full bg-info-600 hover:bg-info-700 text-on-color font-semibold rounded-xl px-6 py-4 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
        >
          {busy === 'preview' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
          <span>{busy === 'preview' ? 'Checking...' : 'Check File'}</span>
        </button>

        {error && (
          <div role="alert" className="bg-danger-500/10 border border-danger-500/20 rounded-xl p-4 flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-danger-400 shrink-0 mt-0.5" />
            <div className="text-sm text-danger-400">{error}</div>
          </div>
        )}

        {preview && (
          <section aria-label="Check result" className="rounded-2xl border border-fg/10 bg-surface p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <Stat label="Rows" value={preview.total} />
              <Stat label="New" value={preview.to_create} />
              <Stat label="Update" value={preview.to_update} />
              <Stat label="Skip" value={preview.to_skip} />
              <Stat label="Errors" value={preview.invalid} danger={preview.invalid > 0} />
            </div>

            {preview.images.files > 0 && (
              <p className="text-sm text-ink-400">
                {preview.images.files} photo(s) for {preview.images.products} product(s). Their current photos will be replaced.
              </p>
            )}
            {preview.images.unmatched.length > 0 && (
              <p className="text-sm text-warning-400">
                No product for: {preview.images.unmatched.slice(0, 10).join(', ')}
                {preview.images.unmatched.length > 10 && ` and ${preview.images.unmatched.length - 10} more`}
              </p>
            )}
            {preview.unknown_columns.length > 0 && (
              <p className="text-sm text-ink-500">Columns that are stored but not shown to customers: {preview.unknown_columns.join(', ')}</p>
            )}

            {preview.rows.length > 0 && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm text-ink-400 cursor-pointer">
                    <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
                    Only rows with errors or warnings ({problems.length})
                  </label>
                  {problems.length > 0 && (
                    <button type="button" onClick={exportProblems} className="flex items-center gap-2 text-sm text-info-400 hover:text-info-300">
                      <Download className="w-4 h-4" /> Download problems
                    </button>
                  )}
                </div>
                <div className="max-h-96 overflow-auto rounded-xl border border-fg/10">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-surface-2 text-left text-xs uppercase text-ink-500">
                      <tr>
                        <th className="px-3 py-2">Excel row</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Result</th>
                        <th className="px-3 py-2">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, SHOWN_ROWS).map((r) => (
                        <tr key={r.row} className="border-t border-fg/5 align-top">
                          <td className="px-3 py-2 text-ink-400">{r.row}</td>
                          <td className="px-3 py-2 font-mono text-heading">{r.sku || '-'}</td>
                          <td className="px-3 py-2 text-ink-300">{r.name || '-'}</td>
                          <td className="px-3 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ACTIONS[r.action].className}`}>{ACTIONS[r.action].label}</span>
                          </td>
                          <td className="px-3 py-2">
                            {r.errors.map((m) => (
                              <p key={m} className="text-danger-400">{m}</p>
                            ))}
                            {r.warnings.map((m) => (
                              <p key={m} className="text-warning-400">{m}</p>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length > SHOWN_ROWS && <p className="text-xs text-ink-500">Showing the first {SHOWN_ROWS} of {rows.length} rows.</p>}
              </>
            )}

            <button
              type="button"
              onClick={() => void importFile()}
              disabled={!canImport || busy !== null}
              className="w-full bg-success-600 hover:bg-success-700 text-on-color font-semibold rounded-xl px-6 py-4 transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center space-x-2"
            >
              {busy === 'import' && <Loader2 className="w-5 h-5 animate-spin" />}
              <span>
                {busy === 'import'
                  ? 'Importing...'
                  : preview.rows.length === 0
                    ? `Import photos for ${preview.images.products} product(s)`
                    : `Import ${writes} product(s)${preview.invalid > 0 ? ` and leave out ${preview.invalid} with errors` : ''}`}
              </span>
            </button>
          </section>
        )}

        {result && (
          <div role="status" className="bg-success-500/10 border border-success-500/20 rounded-xl p-4 space-y-3">
            <div className="flex items-center space-x-3">
              <CheckCircle2 className="w-5 h-5 text-success-400 shrink-0" />
              <div className="font-medium text-success-400">
                {result.status === 'COMPLETED_WITH_ERRORS' ? 'Import finished, some rows or photos were left out' : 'Import finished'}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Total" value={result.total_records} />
              <Stat label="Imported" value={result.success_count} />
              <Stat label="Skipped" value={result.skipped_count} />
              <Stat label="Errors" value={result.error_count} danger={result.error_count > 0} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="bg-canvas border border-fg/5 rounded-lg p-3">
      <p className="text-xs text-ink-400 uppercase font-semibold">{label}</p>
      <p className={`text-xl font-bold mt-1 ${danger ? 'text-danger-400' : 'text-heading'}`}>{value}</p>
    </div>
  );
}
