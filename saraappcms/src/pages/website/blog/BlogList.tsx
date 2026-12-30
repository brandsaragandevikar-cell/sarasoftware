import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Edit2, ExternalLink, Eye, EyeOff, FolderTree, Loader2, Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column } from '../../../components/DataTable/DataTable';
import { useAuthStore } from '../../../store/authStore';
import { askConfirm } from '../../../store/askStore';
import { errorText, notify } from '../../../utils/notify';
import { previewUrl, websiteApi, WEBSITE_ORIGIN } from '../websiteApi';
import { stateOf, type ArticleRow, type ArticleState } from './article';
import { CategoriesDialog } from './CategoriesDialog';
import { PublishDialog } from './PublishDialog';

const STATE_COLOURS: Record<ArticleState, string> = {
  Live: 'border-success-500/20 bg-success-500/10 text-success-300',
  Planned: 'border-info-500/20 bg-info-500/10 text-info-400',
  Draft: 'border-warning-500/20 bg-warning-500/10 text-warning-400',
  Hidden: 'border-fg/10 bg-fg/5 text-ink-400',
};
const iconButton = 'rounded-lg p-2 text-ink-400 transition hover:bg-fg/5 hover:text-heading';

const columns: Column<ArticleRow>[] = [
  {
    id: 'title',
    header: 'Article',
    type: 'text',
    value: (a) => a.title,
    cell: (a) => (
      <div className="flex min-w-64 items-center gap-3">
        {a.cover_image ? (
          <img src={previewUrl(a.cover_image)} alt="" loading="lazy" className="h-11 w-20 shrink-0 rounded-md bg-canvas object-cover" />
        ) : (
          <div className="flex h-11 w-20 shrink-0 items-center justify-center rounded-md border border-fg/5 bg-canvas text-xs text-ink-500">No photo</div>
        )}
        <Link to={`/website/blog/${a.id}`} className="font-semibold text-heading hover:text-info-400 hover:underline">{a.title}</Link>
      </div>
    ),
  },
  { id: 'categories', header: 'Categories', type: 'choice', value: (a) => a.categories.map((c) => c.name) },
  { id: 'published_at', header: 'Date', type: 'date', value: (a) => a.published_at },
  {
    id: 'state',
    header: 'State',
    type: 'choice',
    value: (a) => stateOf(a).state,
    cell: (a) => {
      const { state, text } = stateOf(a);
      return <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATE_COLOURS[state]}`}>{text}</span>;
    },
  },
  { id: 'address', header: 'Web address', type: 'text', value: (a) => `/blog/${a.slug}`, hidden: true },
  { id: 'excerpt', header: 'Short description', type: 'text', value: (a) => a.excerpt, hidden: true },
  { id: 'tags', header: 'Tags', type: 'choice', value: (a) => a.tags, hidden: true },
  { id: 'author', header: 'Author', type: 'choice', value: (a) => a.author, hidden: true },
  { id: 'updated_at', header: 'Last change', type: 'datetime', value: (a) => a.updated_at, hidden: true },
];

/** Website > Blog: all articles. One article opens on its own page (pages/BlogArticle). */
export function BlogList() {
  const token = useAuthStore((s) => s.token);
  const [articles, setArticles] = useState<ArticleRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCategories, setShowCategories] = useState(false);
  /** Ticked articles that get the same state and date */
  const [publishing, setPublishing] = useState<string[] | null>(null);

  const load = useCallback(async () => {
    try {
      setArticles(await websiteApi<ArticleRow[]>('/blog?brief=1', token));
      setError(null);
    } catch (err) {
      setError(errorText(err, 'The articles could not be loaded'));
    }
  }, [token]);
  useEffect(() => void load(), [load]);

  const showOrHide = async (a: ArticleRow) => {
    const show = a.status !== 'ACTIVE';
    if (show && !(await askConfirm({ title: 'Show this article on the website?', text: a.title, yes: 'Show' }))) return;
    try {
      await websiteApi(`/blog/${a.id}`, token, { method: 'PUT', body: JSON.stringify({ status: show ? 'ACTIVE' : 'INACTIVE' }) });
      notify.done(show ? 'The article is on the website in a moment' : 'The article is hidden');
      await load();
    } catch (err) {
      notify.error(err);
    }
  };

  const remove = async (a: ArticleRow) => {
    const text = `“${a.title}”\n\nThe text cannot be brought back. To take it off the website only, hide it instead.`;
    if (!(await askConfirm({ title: 'Delete this article?', text, yes: 'Delete', danger: true }))) return;
    try {
      await websiteApi(`/blog/${a.id}`, token, { method: 'DELETE' });
      notify.done('The article is deleted');
      await load();
    } catch (err) {
      notify.error(err);
    }
  };

  const counts = useMemo(() => {
    const live = articles?.filter((a) => stateOf(a).state === 'Live').length ?? 0;
    return `${articles?.length ?? 0} articles, ${live} on the website now`;
  }, [articles]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="max-w-2xl text-ink-400">Jewellery guides and news. Drafts are not shown on the website until set to Active.</p>
          <p className="mt-1 text-xs text-ink-500">{counts}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setShowCategories(true)} className="flex items-center gap-2 rounded-lg border border-fg/10 bg-surface-2 px-4 py-2 text-heading transition hover:bg-surface-3">
            <FolderTree className="h-4 w-4" /> Categories
          </button>
          <Link to="/website/blog/new" className="flex items-center gap-2 rounded-lg bg-info-600 px-4 py-2 text-on-color transition hover:bg-info-700">
            <Plus className="h-4 w-4" /> Add Article
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-danger-500/20 bg-danger-500/10 p-4 text-danger-400">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p className="flex-1">{error}</p>
          <button type="button" onClick={() => void load()} className="font-semibold underline">Try again</button>
        </div>
      )}

      {articles ? (
        <DataTable
          name="blog"
          title="Articles"
          data={articles}
          columns={columns}
          onBulkEditSelected={setPublishing}
          actions={(a) => (
            <div className="flex items-center gap-1">
              {stateOf(a).state === 'Live' && (
                <a href={`${WEBSITE_ORIGIN}/blog/${a.slug}`} target="_blank" rel="noreferrer" title="View on website" aria-label={`View ${a.title} on website`} className={iconButton}>
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
              <button type="button" onClick={() => void showOrHide(a)} title={a.status === 'ACTIVE' ? 'Hide' : 'Show'} aria-label={`${a.status === 'ACTIVE' ? 'Hide' : 'Show'} ${a.title}`} className={iconButton}>
                {a.status === 'ACTIVE' ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <Link to={`/website/blog/${a.id}`} title="Edit" aria-label={`Edit ${a.title}`} className={iconButton}>
                <Edit2 className="h-4 w-4" />
              </Link>
              <button type="button" onClick={() => void remove(a)} title="Delete" aria-label={`Delete ${a.title}`} className="rounded-lg p-2 text-ink-400 transition hover:bg-danger-500/10 hover:text-danger-400">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}
        />
      ) : (
        !error && (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-info-500" />
          </div>
        )
      )}

      {publishing && (
        <PublishDialog
          ids={publishing}
          onClose={() => setPublishing(null)}
          onSaved={() => {
            setPublishing(null);
            void load();
          }}
        />
      )}

      {showCategories && (
        <CategoriesDialog
          onClose={() => {
            setShowCategories(false);
            void load();
          }}
        />
      )}
    </div>
  );
}
