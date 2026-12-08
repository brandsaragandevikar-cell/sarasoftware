import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPage, type CmsPage, type PageBlock } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';

/** Paragraphs, headings and bullet lists from CMS text (rendered as text, never as HTML). */
export function ContentBlocks({ blocks }: { blocks: PageBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => (
        <section key={i}>
          {block.heading && <h2>{block.heading}</h2>}
          {block.paragraphs.map((p, j) => (
            <p key={j}>{p}</p>
          ))}
          {block.bullets && (
            <ul>
              {block.bullets.map((b, j) => (
                <li key={j}>{b}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

export function ContentPageView({ page }: { page: CmsPage }) {
  return (
    <>
      <PageHeader title={page.title} description={page.description} crumbs={[{ name: page.title }]} />
      <Container className="section-y">
        <article className="prose-sara max-w-3xl">
          <ContentBlocks blocks={page.body} />
        </article>
      </Container>
    </>
  );
}

/** Metadata + page component for a content page managed in CMS > Website > Pages. */
export function contentRoute(slug: string, path = `/${slug}`) {
  async function generateMetadata(): Promise<Metadata> {
    const page = await getPage(slug);
    if (!page) return { title: 'Page not found', robots: { index: false } };
    return pageMetadata({
      title: page.seoTitle ?? page.title,
      description: page.seoDescription ?? page.description,
      path,
    });
  }
  async function Page() {
    const page = await getPage(slug);
    if (!page) notFound();
    return <ContentPageView page={page} />;
  }
  return { generateMetadata, Page };
}
