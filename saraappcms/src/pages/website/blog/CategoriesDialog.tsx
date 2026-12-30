import { useCallback, useEffect, useState } from 'react';
import { Edit2, Loader2, Plus, Trash2 } from 'lucide-react';
import { Dialog } from '../../../components/Dialog';
import { TextAreaField, TextField } from '../../../components/form/fields';
import { useZodForm } from '../../../components/form/useZodForm';
import { useAuthStore } from '../../../store/authStore';
import { askConfirm } from '../../../store/askStore';
import { blogCategorySchema } from '../../../utils/formSchemas';
import { errorText, notify } from '../../../utils/notify';
import { websiteApi } from '../websiteApi';
import type { BlogCategory } from './article';

const EMPTY = { name: '', slug: '', description: '', sort_order: '0' };

/** Add, rename, sort and delete the categories of the blog. */
export function CategoriesDialog({ onClose }: { onClose: () => void }) {
  const token = useAuthStore((s) => s.token);
  const [categories, setCategories] = useState<BlogCategory[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<BlogCategory | 'new' | null>(null);

  const load = useCallback(async () => {
    try {
      setCategories(await websiteApi<BlogCategory[]>('/blog-categories', token));
      setError(null);
    } catch (err) {
      setError(errorText(err, 'The categories could not be loaded'));
    }
  }, [token]);
  useEffect(() => void load(), [load]);

  const remove = async (c: BlogCategory) => {
    const count = c._count?.posts ?? 0;
    const text = `“${c.name}”\n\n${count ? `${count === 1 ? 'Its article stays' : `Its ${count} articles stay`}, without this category.` : 'No article uses it.'}`;
    if (!(await askConfirm({ title: 'Delete this category?', text, yes: 'Delete', danger: true }))) return;
    try {
      await websiteApi(`/blog-categories/${c.id}`, token, { method: 'DELETE' });
      await load();
    } catch (err) {
      notify.error(err);
    }
  };

  return (
    <Dialog title="Blog categories" width="40rem" onCancel={() => (editing ? setEditing(null) : onClose())}>
      {editing ? (
        <CategoryForm
          category={editing === 'new' ? null : editing}
          nextOrder={Math.max(0, ...(categories ?? []).map((c) => c.sort_order)) + 1}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      ) : (
        <>
          <p className="mt-2 text-ink-300">Visitors see a category as soon as one of its articles is live.</p>
          {error && <p role="alert" className="mt-4 text-danger-400">{error}</p>}
          {!categories && !error && <Loader2 className="mx-auto my-8 h-6 w-6 animate-spin text-info-500" />}
          {categories?.length === 0 && <p className="my-6 rounded-xl border border-dashed border-fg/10 py-8 text-center text-ink-500">No categories yet</p>}
          <ul className="mt-4 divide-y divide-fg/5">
            {categories?.map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-heading">{c.name}</p>
                  <p className="truncate text-xs text-ink-500">/blog/category/{c.slug} · {c._count?.posts ?? 0} {c._count?.posts === 1 ? 'article' : 'articles'}</p>
                </div>
                <button type="button" onClick={() => setEditing(c)} title="Edit" aria-label={`Edit ${c.name}`} className="rounded-lg p-2 text-ink-400 transition hover:bg-fg/5 hover:text-heading">
                  <Edit2 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => void remove(c)} title="Delete" aria-label={`Delete ${c.name}`} className="rounded-lg p-2 text-ink-400 transition hover:bg-danger-500/10 hover:text-danger-400">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-lg border border-fg/10 px-4 py-2 text-ink-300 hover:bg-fg/5 hover:text-heading">Close</button>
            <button type="button" onClick={() => setEditing('new')} className="flex items-center gap-2 rounded-lg bg-info-600 px-4 py-2 font-semibold text-on-color hover:bg-info-700">
              <Plus className="h-4 w-4" /> Add category
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

function CategoryForm({ category, nextOrder, onCancel, onSaved }: { category: BlogCategory | null; nextOrder: number; onCancel: () => void; onSaved: () => void }) {
  const token = useAuthStore((s) => s.token);
  const form = useZodForm(
    blogCategorySchema,
    category
      ? { name: category.name, slug: category.slug, description: category.description ?? '', sort_order: String(category.sort_order) }
      : { ...EMPTY, sort_order: String(nextOrder) },
  );
  const { errors, isSubmitting } = form.formState;
  const { setFocus } = form;
  useEffect(() => setFocus('name'), [setFocus]);

  const save = form.handleSubmit(async (values) => {
    try {
      const body = JSON.stringify(values);
      if (category) await websiteApi(`/blog-categories/${category.id}`, token, { method: 'PUT', body });
      else await websiteApi('/blog-categories', token, { method: 'POST', body });
      notify.done('The category is saved');
      onSaved();
    } catch (err) {
      const text = errorText(err);
      if (/with this name/.test(text)) form.setError('name', { message: 'There is a category with this name already' }, { shouldFocus: true });
      else if (/with this slug|web address/.test(text)) form.setError('slug', { message: /with this slug/.test(text) ? 'Another category has this web address' : text }, { shouldFocus: true });
      else notify.error(text);
    }
  });

  return (
    <form noValidate onSubmit={save} className="mt-4 space-y-4">
      <TextField label="Name" required placeholder="e.g. Bridal Jewellery" error={errors.name?.message} {...form.register('name')} />
      <div>
        <TextField label="Web address" placeholder="Made from the name if left empty" error={errors.slug?.message} {...form.register('slug')} />
        <p className="mt-1 text-xs text-ink-500">/blog/category/… {category && 'Google knows this page by its address, so change it only when it is wrong.'}</p>
      </div>
      <TextAreaField label="Introduction" placeholder="One or two sentences on the category page, good for Google" className="h-20 resize-y" error={errors.description?.message} {...form.register('description')} />
      <TextField label="Display order" type="number" min={0} error={errors.sort_order?.message} {...form.register('sort_order')} />
      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} disabled={isSubmitting} className="rounded-lg border border-fg/10 px-4 py-2 text-ink-300 hover:bg-fg/5 hover:text-heading disabled:opacity-50">Back</button>
        <button type="submit" disabled={isSubmitting} className="rounded-lg bg-info-600 px-4 py-2 font-semibold text-on-color hover:bg-info-700 disabled:opacity-50">{isSubmitting ? 'Saving…' : 'Save category'}</button>
      </div>
    </form>
  );
}
