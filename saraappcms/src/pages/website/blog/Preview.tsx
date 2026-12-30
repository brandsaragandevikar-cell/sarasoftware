import { useEffect, useState } from 'react';
import { Loader2, Monitor, Smartphone } from 'lucide-react';
import { Dialog } from '../../../components/Dialog';
import { useAuthStore } from '../../../store/authStore';
import { BACKEND_ORIGIN } from '../../../utils/api';
import { errorText } from '../../../utils/notify';
import { previewUrl, websiteApi } from '../websiteApi';
import { toEditor, type ArticleForm } from './article';
import { previewPage } from './previewPage';

interface Cleaned {
  html: string;
  css: string;
  scope: string;
  removed: string[];
}

/** The article as visitors will see it, before it is saved. The server cleans it in the same way as for the website. */
export function Preview({ form, date, categories, onClose }: { form: ArticleForm; date: string; categories: string[]; onClose: () => void }) {
  const [phone, setPhone] = useState(false);
  const [cleaned, setCleaned] = useState<Cleaned | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let open = true;
    const { content, content_format, content_css } = form;
    websiteApi<Cleaned>('/blog/preview', useAuthStore.getState().token, { method: 'POST', body: JSON.stringify({ content, content_format, content_css }) })
      .then((answer) => open && setCleaned(answer))
      .catch((err) => open && setError(errorText(err, 'The preview could not be made')));
    return () => {
      open = false;
    };
  }, [form]);

  const page = cleaned && previewPage({
    title: form.title || 'Without a title',
    date,
    author: form.author,
    categories,
    banner: previewUrl(form.banner_image),
    card: previewUrl(form.cover_image),
    html: toEditor(cleaned.html, BACKEND_ORIGIN),
    css: cleaned.css.replace(/url\((["']?)\/uploads\//g, `url($1${BACKEND_ORIGIN}/uploads/`),
    scope: cleaned.scope,
  });
  const width = (on: boolean) => `flex items-center gap-2 px-3 py-1.5 ${on ? 'bg-info-500/20 text-info-400' : 'text-ink-300 hover:bg-fg/5'}`;

  return (
    <Dialog title="Preview" width="76rem" onCancel={onClose}>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex overflow-hidden rounded-lg border border-fg/10">
          <button type="button" aria-pressed={!phone} onClick={() => setPhone(false)} className={width(!phone)}><Monitor className="h-4 w-4" /> Computer</button>
          <button type="button" aria-pressed={phone} onClick={() => setPhone(true)} className={width(phone)}><Smartphone className="h-4 w-4" /> Phone</button>
        </div>
        <button type="button" data-autofocus onClick={onClose} className="rounded-lg border border-fg/10 px-4 py-2 text-ink-300 hover:bg-fg/5 hover:text-heading">Close</button>
      </div>
      {error && <p role="alert" className="mt-4 text-danger-400">{error}</p>}
      {cleaned && cleaned.removed.length > 0 && <LeftOut parts={cleaned.removed} />}
      <div className="mt-4 flex h-[70vh] justify-center rounded-xl border border-fg/10 bg-surface-3">
        {/* An empty sandbox: no scripts, no forms, no way out of the frame */}
        {page ? (
          <iframe title="Preview of the article" sandbox="" srcDoc={page} className="h-full max-w-full rounded-xl bg-white" style={{ width: phone ? 390 : '100%' }} />
        ) : (
          !error && <Loader2 className="h-8 w-8 animate-spin self-center text-info-500" />
        )}
      </div>
    </Dialog>
  );
}

/** What the server took out of the text */
export const LeftOut = ({ parts }: { parts: string[] }) => (
  <div role="status" className="mt-4 rounded-xl border border-warning-500/20 bg-warning-500/10 p-4 text-warning-400">
    <p className="font-semibold">Left out, because it is not safe or not allowed on the website:</p>
    <ul className="mt-1 list-disc pl-5">
      {parts.map((part) => <li key={part}>{part}</li>)}
    </ul>
  </div>
);
