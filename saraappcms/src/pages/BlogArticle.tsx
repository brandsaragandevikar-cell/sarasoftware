import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CalendarDays, ExternalLink, Eye, FileText, Images, Loader2, Save, Search, TextCursorInput } from 'lucide-react';
import { useWatch, type Control } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SelectField, TextAreaField, TextField } from '../components/form/fields';
import { useZodForm } from '../components/form/useZodForm';
import { FormSection } from '../components/product-row/FormSection';
import { askConfirm } from '../store/askStore';
import { useAuthStore } from '../store/authStore';
import { indiaDay, showDateTime } from '../utils/date';
import { errorText, notify } from '../utils/notify';
import { ImageField } from './website/ImageField';
import { articleSchema, bodyOf, formOf, linesOf, sameForm, slugOf, stateOf, type Article, type ArticleForm, type BlogCategory } from './website/blog/article';
import { dropCopy, readCopy, saveCopy } from './website/blog/backup';
import { CategoriesDialog } from './website/blog/CategoriesDialog';
import { LeftOut, Preview } from './website/blog/Preview';
import { SeoCheck } from './website/blog/SeoCheck';
import { useLeaveGuard } from './website/blog/useLeaveGuard';
import { previewUrl, websiteApi, WEBSITE_ORIGIN } from './website/websiteApi';

// Only the editor that is used is loaded
const RichEditor = lazy(() => import('./website/blog/RichEditor'));
const CodeEditor = lazy(() => import('./website/blog/CodeEditor'));

const LIST = '/website?tab=blog';
const tokenNow = () => useAuthStore.getState().token;

interface Loaded {
  id: string;
  article: Article | null;
  /** Unsaved text of an earlier visit that the person wants back */
  copy: ArticleForm | null;
}

async function unsavedCopy(person: string, id: string, article: Article | null): Promise<ArticleForm | null> {
  const copy = readCopy(person, id);
  if (!copy || sameForm(copy.form, formOf(article))) return null;
  const newer = article && Date.parse(article.updated_at) > copy.savedAt ? '\n\nAttention: the article was saved after that, on ' + showDateTime(article.updated_at) + '.' : '';
  const wanted = await askConfirm({
    title: 'Unsaved text found',
    text: `“${copy.form.title || 'Without a title'}”, written on this computer on ${showDateTime(copy.savedAt)}, was not saved.${newer}`,
    yes: 'Use this text',
    no: 'Start without it',
  });
  return wanted ? copy.form : null;
}

/** Website > Blog > one article: /website/blog/new or /website/blog/<id> */
export default function BlogArticle() {
  const { id = 'new' } = useParams();
  const person = useAuthStore((s) => s.user?.id) ?? '';
  const navigate = useNavigate();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A new article got its id with the first save: it is open already
  const justSaved = useRef<string | null>(null);

  // Not again after signing in again: the text of the person would be replaced
  useEffect(() => {
    if (justSaved.current === id) return;
    let open = true;
    const load = async () => {
      setLoaded(null);
      setError(null);
      try {
        const article = id === 'new' ? null : await websiteApi<Article>(`/blog/${id}`, tokenNow());
        await Promise.resolve();
        if (!open) return;
        const copy = await unsavedCopy(person, id, article);
        if (open) setLoaded({ id, article, copy });
      } catch (err) {
        if (open) setError(errorText(err, 'The article could not be loaded'));
      }
    };
    void load();
    return () => {
      open = false;
    };
  }, [id, person, attempt]);

  if (error) {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger-500/20 bg-danger-500/10 p-4 text-danger-400">
        <AlertCircle className="h-5 w-5 shrink-0" />
        <p className="flex-1">{error}</p>
        <button type="button" onClick={() => setAttempt((n) => n + 1)} className="font-semibold underline">Try again</button>
        <Link to={LIST} className="font-semibold underline">All articles</Link>
      </div>
    );
  }
  if (!loaded) return <Loader2 className="mx-auto my-24 h-8 w-8 animate-spin text-info-500" />;
  return (
    <ArticleEditor
      key={loaded.id}
      start={loaded.article}
      copy={loaded.copy}
      person={person}
      onCreated={(newId) => {
        justSaved.current = newId;
        navigate(`/website/blog/${newId}`, { replace: true });
      }}
    />
  );
}

function ArticleEditor({ start, copy, person, onCreated }: { start: Article | null; copy: ArticleForm | null; person: string; onCreated: (id: string) => void }) {
  const navigate = useNavigate();
  const [article, setArticle] = useState(start);
  const form = useZodForm(articleSchema, copy ?? formOf(start));
  const { errors, isSubmitting } = form.formState;
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [showCategories, setShowCategories] = useState(false);
  const [preview, setPreview] = useState<ArticleForm | null>(null);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [unsaved, setUnsaved] = useState(copy !== null);
  // A new number makes the editors start again from the text of the form
  const [editors, setEditors] = useState({ round: 0, takeOver: false });
  const contentBox = useRef<HTMLDivElement>(null);

  const saved = useRef<ArticleForm>(formOf(start));
  const key = article?.id ?? 'new';
  const { getValues, setValue, subscribe } = form;
  const changed = useCallback(() => !sameForm(saved.current, getValues()), [getValues]);

  /* ---- Safety copy: one second after the last change, and when the page is left or closed ---- */
  const timer = useRef(0);
  const writeCopy = useCallback(() => {
    if (!timer.current) return;
    window.clearTimeout(timer.current);
    timer.current = 0;
    if (changed()) saveCopy(person, key, getValues());
    else dropCopy(person, key);
  }, [changed, getValues, person, key]);
  const forgetCopy = () => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    dropCopy(person, key);
  };
  useEffect(() => {
    const stop = subscribe({
      formState: { values: true },
      callback: () => {
        setUnsaved(changed());
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(writeCopy, 1000);
      },
    });
    window.addEventListener('pagehide', writeCopy);
    return () => {
      stop();
      window.removeEventListener('pagehide', writeCopy);
      writeCopy();
    };
  }, [subscribe, changed, writeCopy]);

  const mayLeave = async () => {
    if (!changed()) return true;
    const leave = await askConfirm({ title: 'Leave without saving?', text: 'What you changed in this article is not saved yet.', yes: 'Leave', no: 'Stay', danger: true });
    if (leave) forgetCopy();
    return leave;
  };
  useLeaveGuard(unsaved, mayLeave);

  /* ---- Categories ---- */
  const loadCategories = useCallback(async () => {
    try {
      const list = await websiteApi<BlogCategory[]>('/blog-categories', tokenNow());
      setCategories(list);
      const chosen = getValues('category_ids');
      const known = chosen.filter((id) => list.some((c) => c.id === id));
      if (known.length < chosen.length) setValue('category_ids', known);
    } catch (err) {
      notify.error(err, 'The categories could not be loaded');
    }
  }, [getValues, setValue]);
  useEffect(() => void loadCategories(), [loadCategories]);

  /* ---- Address: follows the title of a new article until someone writes an own one ---- */
  const ownAddress = useRef(Boolean(start) || (copy !== null && copy.slug !== slugOf(copy.title)));
  const title = form.register('title', {
    onChange: () => {
      if (!ownAddress.current) setValue('slug', slugOf(getValues('title')), { shouldValidate: Boolean(errors.slug) });
    },
  });
  const slug = form.register('slug', {
    onChange: () => {
      ownAddress.current = true;
    },
    onBlur: () => setValue('slug', slugOf(getValues('slug')), { shouldValidate: Boolean(errors.slug) }),
  });

  /* ---- Saving ---- */
  const save = form.handleSubmit(
    async (values) => {
      const sent = { ...values, slug: values.slug || slugOf(values.title) };
      if (!sent.slug) {
        form.setError('slug', { message: 'Please write a web address in English letters, for example gold-care-tips' }, { shouldFocus: true });
        return;
      }
      const before = getValues();
      try {
        const answer = await websiteApi<Article & { removed: string[] }>(article ? `/blog/${article.id}` : '/blog', tokenNow(), {
          method: article ? 'PUT' : 'POST',
          body: JSON.stringify(bodyOf(sent)),
        });
        forgetCopy();
        // The boxes show what was saved, but nothing that was typed in the meantime is lost
        const now = formOf(answer);
        const cleaned = answer.removed.length > 0;
        if (!cleaned) now.content = before.content;
        saved.current = now;
        const untouched = sameForm(before, getValues());
        if (untouched) for (const name of Object.keys(now) as (keyof ArticleForm)[]) setValue(name, now[name]);
        if (cleaned && untouched) setEditors((e) => ({ round: e.round + 1, takeOver: false }));
        window.clearTimeout(timer.current);
        timer.current = 0;
        setUnsaved(changed());
        setLeftOut(answer.removed);
        ownAddress.current = true;
        setArticle(answer);
        const { state, text } = stateOf(answer);
        notify.done({ Live: 'Saved. The website shows it in a moment', Planned: `Saved. ${text}`, Draft: 'The draft is saved', Hidden: 'Saved. The article is hidden' }[state]);
        if (!article) onCreated(answer.id);
      } catch (err) {
        showProblem(errorText(err));
      }
    },
    (wrong) => {
      if (wrong.content && Object.keys(wrong).length === 1) contentBox.current?.scrollIntoView({ block: 'center' });
    },
  );
  const showProblem = (text: string) => {
    if (/^The CSS has a mistake/.test(text)) form.setError('content_css', { message: text });
    else if (/no text yet/.test(text)) form.setError('content', { message: 'Please write the text of the article' });
    else if (/with this slug already exists/.test(text)) form.setError('slug', { message: 'Another article has this web address' }, { shouldFocus: true });
    else if (/web address/.test(text)) form.setError('slug', { message: text }, { shouldFocus: true });
    else notify.error(text);
    if (/categories does not exist/.test(text)) void loadCategories();
  };

  /* ---- Content ---- */
  const format = useWatch({ control: form.control, name: 'content_format' });
  const setContent = (name: 'content' | 'content_css', text: string) => setValue(name, text, { shouldValidate: Boolean(form.getFieldState(name).error) });
  const switchTo = async (next: ArticleForm['content_format']) => {
    if (next === format) return;
    const { content } = getValues();
    if (next === 'RICH' && content.trim()) {
      const text = 'It keeps text, headings, lists, links, photos and tables. Special design (own CSS, columns, boxes) is lost when you save.';
      if (!(await askConfirm({ title: 'Change to the visual editor?', text, yes: 'Change', danger: true }))) return;
    }
    // In an empty new article only the editor was chosen: nothing to save, nothing to ask when someone leaves
    if (!article && !content.trim() && !getValues('content_css').trim()) saved.current = { ...saved.current, content_format: next };
    if (next === 'HTML') setValue('content', linesOf(content));
    setValue('content_format', next);
    setEditors((e) => ({ round: e.round + 1, takeOver: next === 'RICH' }));
  };

  const state = article && stateOf(article);
  const Editors = `${format}-${editors.round}`;

  return (
    <>
      <form noValidate onSubmit={save} aria-label="Article">
        <Link to={LIST} className="mb-3 inline-flex items-center gap-2 text-ink-400 hover:text-heading">
          <ArrowLeft className="h-4 w-4" /> All articles
        </Link>
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h2 className="text-[20px] font-semibold text-heading">{article ? 'Edit article' : 'New article'}</h2>
          {state && <span className="rounded-full border border-fg/10 bg-fg/5 px-2.5 py-0.5 text-xs font-medium text-ink-300">{state.text}</span>}
          {unsaved && <span className="text-xs text-warning-400">Not saved yet</span>}
          {state?.state === 'Live' && article && (
            <a href={`${WEBSITE_ORIGIN}/blog/${article.slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[13px] text-info-400 hover:underline">
              <ExternalLink className="h-3.5 w-3.5" /> View on website
            </a>
          )}
        </div>
        {leftOut.length > 0 && <div className="mb-5"><LeftOut parts={leftOut} /></div>}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-5">
            <FormSection icon={FileText} title="Basic information">
              <div className="space-y-4">
                <TextField label="Title" required maxLength={200} error={errors.title?.message} {...title} />
                <div>
                  <TextField label="Web address" placeholder="gold-care-tips" spellCheck={false} error={errors.slug?.message} {...slug} />
                  <Address control={form.control} wasLive={state?.state === 'Live'} savedSlug={article?.slug} />
                </div>
                <div>
                  <TextAreaField label="Short description" placeholder="One or two sentences: what does the reader learn?" className="h-20 resize-y" error={errors.excerpt?.message} {...form.register('excerpt')} />
                  <Letters control={form.control} name="excerpt" best={160} />
                </div>
                <fieldset>
                  <legend className="mb-1.5 text-sm font-medium text-ink-400">Categories</legend>
                  <CategoryChoice control={form.control} categories={categories} onChange={(ids) => setValue('category_ids', ids)} />
                  <button type="button" onClick={() => setShowCategories(true)} className="mt-2 text-[13px] text-info-400 hover:underline">Add or change categories</button>
                </fieldset>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Tags, with commas" placeholder="gold, care, wedding" error={errors.tags?.message} {...form.register('tags')} />
                  <TextField label="Author" placeholder="Empty: the shop" error={errors.author?.message} {...form.register('author')} />
                </div>
              </div>
            </FormSection>

            <FormSection icon={Images} title="Photos">
              <div className="grid gap-6 lg:grid-cols-2">
                <Photo control={form.control} name="cover_image" title="Card image" hint="In the list, and when someone shares the article" width={1200} height={630} onChange={(url) => setValue('cover_image', url)} />
                <Photo control={form.control} name="banner_image" title="Top banner" hint="Wide photo above the article. Empty: the card image" width={2280} height={600} onChange={(url) => setValue('banner_image', url)} />
              </div>
            </FormSection>

            <FormSection icon={TextCursorInput} title="Content">
              <div ref={contentBox} className="scroll-mt-20">
                <div role="group" aria-label="Kind of editor" className="mb-4 inline-flex overflow-hidden rounded-lg border border-fg/10">
                  {(['RICH', 'HTML'] as const).map((kind) => (
                    <button key={kind} type="button" aria-pressed={format === kind} onClick={() => void switchTo(kind)} className={`px-4 py-2 ${format === kind ? 'bg-info-500/20 text-info-400' : 'text-ink-300 hover:bg-fg/5'}`}>
                      {kind === 'RICH' ? 'Visual editor' : 'HTML & CSS'}
                    </button>
                  ))}
                </div>
                <Suspense fallback={<Loader2 className="mx-auto my-24 h-6 w-6 animate-spin text-info-500" />}>
                  {format === 'RICH' ? (
                    <RichEditor key={Editors} html={getValues('content')} takeOver={editors.takeOver} onChange={(html) => setContent('content', html)} />
                  ) : (
                    <CodeEditor key={Editors} html={getValues('content')} css={getValues('content_css')} onHtml={(html) => setContent('content', html)} onCss={(css) => setContent('content_css', css)} />
                  )}
                </Suspense>
                {errors.content && <p role="alert" className="mt-2 text-sm text-danger-400">{errors.content.message}</p>}
                {errors.content_css && <p role="alert" className="mt-2 text-sm text-danger-400">{errors.content_css.message}</p>}
              </div>
            </FormSection>
          </div>

          <div className="min-w-0 space-y-5">
            <FormSection icon={CalendarDays} title="Publishing">
              <div className="space-y-4">
                <SelectField label="State" error={errors.status?.message} {...form.register('status')}>
                  <option value="DRAFT">Draft (staff only)</option>
                  <option value="ACTIVE">Active (on the website)</option>
                  <option value="INACTIVE">Hidden</option>
                </SelectField>
                <TextField label="Date" type="date" error={errors.published_at?.message} {...form.register('published_at')} />
                <PublishNote control={form.control} />
              </div>
            </FormSection>
            <FormSection icon={Search} title="Google">
              <div className="space-y-4">
                <TextField label="Main search words" placeholder="e.g. clean silver jewellery" error={errors.focus_keyword?.message} {...form.register('focus_keyword')} />
                <TextField label="Google title" placeholder="Empty: the title" error={errors.seo_title?.message} {...form.register('seo_title')} />
                <TextAreaField label="Google description" placeholder="Empty: the short description" className="h-20 resize-y" error={errors.seo_description?.message} {...form.register('seo_description')} />
                <SeoCheck control={form.control} />
              </div>
            </FormSection>
          </div>
        </div>

        {/* z-20: above the text tools, below the top line of the CMS */}
        <div className="sticky bottom-0 z-20 -mx-6 -mb-6 mt-6 flex flex-wrap justify-end gap-3 border-t border-fg/10 bg-surface px-6 py-3">
          <button type="button" onClick={() => void mayLeave().then((leave) => leave && navigate(LIST))} className="rounded-lg border border-fg/10 px-4 py-2 text-ink-300 hover:bg-fg/5 hover:text-heading">Cancel</button>
          <button type="button" onClick={() => setPreview(getValues())} className="flex items-center gap-2 rounded-lg border border-fg/10 bg-surface-2 px-4 py-2 text-heading hover:bg-surface-3">
            <Eye className="h-4 w-4" /> Preview
          </button>
          <button type="submit" disabled={isSubmitting} className="flex items-center gap-2 rounded-lg bg-info-600 px-5 py-2 font-semibold text-on-color hover:bg-info-700 disabled:opacity-50">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {isSubmitting ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
      {/* Not inside the form: these windows have their own */}
      {preview && (
        <Preview
          form={preview}
          date={dateText(preview.published_at)}
          categories={categories.filter((c) => preview.category_ids.includes(c.id)).map((c) => c.name)}
          onClose={() => setPreview(null)}
        />
      )}
      {showCategories && (
        <CategoriesDialog
          onClose={() => {
            setShowCategories(false);
            void loadCategories();
          }}
        />
      )}
    </>
  );
}

/** As on the website: 29 December 2026 */
const dateText = (day: string) => new Date(`${day || indiaDay()}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ---- Parts that follow one box, so that typing does not draw the whole page again ---- */
type FormControl = Control<ArticleForm, unknown, ArticleForm>;
const note = 'mt-1 text-xs text-ink-500';

function Address({ control, wasLive, savedSlug }: { control: FormControl; wasLive: boolean; savedSlug?: string }) {
  const [slug, title] = useWatch({ control, name: ['slug', 'title'] });
  const address = slug || slugOf(title);
  return (
    <>
      <p className={`${note} break-all`}>{address ? `${WEBSITE_ORIGIN}/blog/${address}` : 'Made from the title, in English letters'}</p>
      {wasLive && savedSlug !== address && address && <p className={note}>The earlier address goes on working and leads to the new one.</p>}
    </>
  );
}

function Letters({ control, name, best }: { control: FormControl; name: 'excerpt'; best: number }) {
  const length = useWatch({ control, name }).length;
  return <p className={length > best ? 'mt-1 text-xs text-warning-400' : note}>{length} letters. Google shows about {best}.</p>;
}

function CategoryChoice({ control, categories, onChange }: { control: FormControl; categories: BlogCategory[]; onChange: (ids: string[]) => void }) {
  const chosen = useWatch({ control, name: 'category_ids' });
  if (!categories.length) return <p className="text-[13px] text-ink-500">No categories yet</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {categories.map((c) => {
        const on = chosen.includes(c.id);
        return (
          <label key={c.id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-[13px] ${on ? 'border-info-500/40 bg-info-500/10 text-info-400' : 'border-fg/10 text-ink-300 hover:bg-fg/5'}`}>
            <input type="checkbox" checked={on} onChange={() => onChange(on ? chosen.filter((id) => id !== c.id) : [...chosen, c.id])} className="accent-info-600" />
            {c.name}
          </label>
        );
      })}
    </div>
  );
}

function Photo({ control, name, title, hint, width, height, onChange }: {
  control: FormControl;
  name: 'cover_image' | 'banner_image';
  title: string;
  hint: string;
  width: number;
  height: number;
  onChange: (url: string) => void;
}) {
  const url = useWatch({ control, name });
  const [size, setSize] = useState<{ url: string; width: number; height: number } | null>(null);
  useEffect(() => {
    const src = previewUrl(url);
    if (!src) return;
    const image = new Image();
    image.onload = () => setSize({ url, width: image.naturalWidth, height: image.naturalHeight });
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [url]);
  const small = size?.url === url && size.width < width * 0.8;
  return (
    <div role="group" aria-label={title} className="min-w-0">
      <p className="text-sm font-medium text-ink-400">{title}</p>
      <p className="mb-2 mt-0.5 text-xs text-ink-500">{hint}. Best size: {width} × {height}</p>
      <ImageField value={url} onChange={onChange} />
      {small && <p className="mt-2 text-xs text-warning-400">This photo is only {size.width} × {size.height}, so it may not look sharp.</p>}
    </div>
  );
}

function PublishNote({ control }: { control: FormControl }) {
  const [status, day] = useWatch({ control, name: ['status', 'published_at'] });
  if (status !== 'ACTIVE') return <p className={note}>Visitors do not see this article.</p>;
  if (day > indiaDay()) return <p className={note}>Visitors see it from {dateText(day)} on. Nobody has to do anything on that day.</p>;
  return <p className={note}>{day ? 'Visitors see it as soon as you save.' : 'Without a date it gets the date of today.'}</p>;
}
