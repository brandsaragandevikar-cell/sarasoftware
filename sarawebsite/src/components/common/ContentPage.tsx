import { contentPages } from '@/config/site';
import { Container, PageHeader } from '@/components/layout/primitives';

/** Renders a simple content page (About, policies) from the settings file. */
export function ContentPageView({ slug }: { slug: keyof typeof contentPages }) {
  const page = contentPages[slug];
  return (
    <>
      <PageHeader title={page.title} description={page.description} crumbs={[{ name: page.title }]} />
      <Container className="section-y">
        <article className="prose-sara max-w-3xl">
          {page.body.map((block, i) => (
            <section key={i}>
              {block.heading && <h2>{block.heading}</h2>}
              {block.paragraphs.map((p) => (
                <p key={p.slice(0, 40)}>{p}</p>
              ))}
            </section>
          ))}
        </article>
      </Container>
    </>
  );
}
