import { useEffect, useState } from 'react';
import { FilePlus2, FilePenLine, Undo2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { apiRequest } from '../../utils/api';
import { AddProducts } from './AddProducts';
import { EditProducts } from './EditProducts';
import { ApiError, linkButton, useImportApi } from './importApi';
import { ErrorBox } from './shared';
import { showDateTime } from '../../utils/date';
import { askConfirm } from '../../store/askStore';

interface LastUpload {
  id: string;
  file_name: string;
  started_at: string;
  uploaded_by: string;
  added: number;
  replaced: number;
  deleted: number;
  undone: { at: string } | null;
  can_undo: boolean;
}

interface PageState {
  last: LastUpload | null;
  products_now: number;
}

const WAYS = [
  { value: 'edit', icon: FilePenLine, title: 'Edit existing products', text: 'Download all products, change the Excel and upload it again.' },
  { value: 'add', icon: FilePlus2, title: 'Add new products', text: 'Fill in the sample Excel. Existing products are not touched.' },
] as const;

/** The two ways to work with products in Excel, and undo for the last upload. */
export function ProductExcel() {
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.user?.role);
  const api = useImportApi<'undo'>();
  const [way, setWay] = useState<(typeof WAYS)[number]['value'] | null>(null);
  const [state, setState] = useState<PageState | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);
  useEffect(() => {
    let open = true;
    void apiRequest<{ data: PageState }>('/admin/products/import/last', token ?? '')
      .then(({ data }) => open && setState(data))
      .catch(() => undefined); // the page works without it
    return () => {
      open = false;
    };
  }, [token, version]);

  const saved = () => {
    setMessage(null);
    load();
  };

  const last = state?.last;
  const undo = async () => {
    if (!last) return;
    const parts = [
      last.added && `${last.added} added product(s) are removed`,
      last.replaced && `${last.replaced} changed product(s) get their old values back`,
      last.deleted && `${last.deleted} deleted product(s) come back`,
    ].filter(Boolean);
    if (!(await askConfirm({ title: 'Undo this upload?', text: `Undo the upload of ${last.file_name}?\n\n${parts.join('\n')}`, yes: 'Undo' }))) return;
    void api.run('undo', async () => {
      const send = (force: boolean) =>
        api.request(`/${last.id}/undo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force }) });
      try {
        await send(false);
      } catch (err) {
        const changedSince = err instanceof ApiError && err.code === 'CHANGED_SINCE';
        if (!changedSince || !(await askConfirm({ title: 'Undo anyway?', text: err.message, yes: 'Undo anyway', danger: true }))) throw err;
        await send(true);
      }
      setMessage('The last upload was undone. All its products are as they were before.');
      load();
    });
  };

  return (
    <div className="w-full bg-surface-2/80 border border-fg/10 rounded-3xl p-8 shadow-2xl space-y-8">
      <div className="flex justify-between items-start gap-4">
        <div>
          <h2 className="text-[20px] font-semibold text-heading">Products in Excel</h2>
          <p className="text-ink-400 mt-1">{state ? `${state.products_now} products in the CMS now.` : 'Choose what you want to do.'}</p>
        </div>
        <button type="button" onClick={() => navigate('/products')} className="p-2 text-ink-400 hover:text-heading bg-fg/5 hover:bg-fg/10 border border-fg/10 rounded-lg transition" title="Close and return to products">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {WAYS.map(({ value, icon: Icon, title, text }) => (
          <button
            key={value}
            type="button"
            aria-pressed={way === value}
            onClick={() => setWay(value)}
            className={`flex items-start gap-4 text-left rounded-2xl border p-5 transition ${way === value ? 'border-info-500 bg-info-500/5' : 'border-fg/10 bg-canvas hover:bg-fg/5'}`}
          >
            <Icon className="w-6 h-6 text-info-400 shrink-0 mt-0.5" />
            <span>
              <span className="block font-semibold text-heading">{title}</span>
              <span className="block text-sm text-ink-500 mt-1">{text}</span>
            </span>
          </button>
        ))}
      </div>

      {way === 'edit' && <EditProducts onSaved={saved} />}
      {way === 'add' && <AddProducts onSaved={saved} />}

      {last && (
        <section aria-label="Last upload" className="flex flex-wrap items-center justify-between gap-4 border-t border-fg/10 pt-6">
          <div className="text-sm">
            <p className="text-heading font-medium">Last upload: {last.file_name}</p>
            <p className="text-ink-500 mt-1">
              {showDateTime(last.started_at)} by {last.uploaded_by}. {last.added} added, {last.replaced} replaced, {last.deleted} deleted.
              {last.undone && ' This upload was undone.'}
            </p>
          </div>
          {last.can_undo && (role === 'ADMIN' || role === 'SUPER_ADMIN') && (
            <button type="button" className={linkButton} disabled={api.busy !== null} onClick={() => void undo()}>
              <Undo2 className="w-4 h-4" /> {api.busy === 'undo' ? 'Undoing...' : 'Undo last upload'}
            </button>
          )}
        </section>
      )}
      <ErrorBox message={api.error} />
      {message && <p role="status" className="text-sm text-success-400">{message}</p>}
    </div>
  );
}
