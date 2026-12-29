import type { BlogPost } from '@/lib/api/website';
import { ContentBlocks } from '@/components/common/ContentPage';

/** Jump links to the main headings of a long article. */
function InThisArticle({ headings }: { headings: { id: string; text: string }[] }) {
  if (headings.length < 3) return null;
  return (
    <nav aria-labelledby="in-this-article" className="mb-8 rounded-lg border border-line bg-surface px-5 py-4">
      <h2 id="in-this-article" className="font-body text-sm font-semibold uppercase tracking-[var(--tracking-wide)] text-gold-text">
        In this article
      </h2>
      <ol className="mt-2 grid gap-x-8 text-sm sm:grid-cols-2">
        {headings.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`} className="block py-1.5 text-ink-soft hover:text-primary hover:underline">
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function ArticleBody({ post }: { post: BlogPost }) {
  if (!post.article) {
    return (
      <div className="prose-sara">
        <ContentBlocks blocks={post.body} />
      </div>
    );
  }
  const { html, css, scope, headings } = post.article;
  return (
    <>
      <InThisArticle headings={headings} />
      {/* The backend has cleaned this HTML and limited the CSS to `scope` (saraappbackend/src/website/blog-html.ts) */}
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <div className={css ? 'prose-sara article-text article-own' : 'prose-sara article-text'}>
        <div className={scope} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </>
  );
}
