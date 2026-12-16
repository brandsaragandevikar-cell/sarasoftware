import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Mail, MessageCircle, Phone } from 'lucide-react';
import { site } from '@/config/site';
import { getPage, getWebsiteContent, type CmsPage, type PageBlock } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { slugify } from '@/lib/utils/format';
import { policyLinks } from '@/components/layout/nav';
import { Container, PageHeader } from '@/components/layout/primitives';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';

/** Anchor for a section, so the "On this page" links can jump to it. The number keeps repeated headings apart. */
const sectionId = (heading: string, index: number) => `${slugify(heading) || 'section'}-${index}`;

/** Paragraphs, headings and bullet lists from CMS text (rendered as text, never as HTML). */
export function ContentBlocks({ blocks }: { blocks: PageBlock[] }) {
  return (
    <>
      {blocks.map((block, i) => (
        <section key={i} id={block.heading ? sectionId(block.heading, i) : undefined} className="scroll-mt-24">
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

const panelLink = 'py-1.5 text-sm text-ink-soft hover:text-primary hover:underline';

function SectionLinks({ sections }: { sections: { id: string; title: string }[] }) {
  return (
    <ul>
      {sections.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className={`${panelLink} block`}>
            {s.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Text page with a side panel: section links, the other policies and contact details. The panel
 * stays in view on wide screens; on smaller ones the section links move above the text and the
 * rest below it.
 */
export async function ContentPageView({ page }: { page: CmsPage }) {
  const { contact } = await getWebsiteContent();
  const sections = page.body.flatMap((b, i) => (b.heading ? [{ id: sectionId(b.heading, i), title: b.heading }] : []));
  const showSections = sections.length > 1;
  const otherPolicies = policyLinks.filter((l) => l.href !== `/${page.slug}`);
  const panelHeading = 'mb-2 font-heading text-lg text-ink';

  return (
    <>
      <PageHeader title={page.title} description={page.description} crumbs={[{ name: page.title }]} />
      <Container className="section-y grid items-start gap-10 lg:grid-cols-[minmax(0,56rem)_21rem] lg:justify-between lg:gap-14">
        {showSections && (
          <details className="rounded-lg border border-line bg-surface px-5 py-3 lg:hidden">
            <summary className="cursor-pointer py-1 font-heading text-lg text-ink">On this page</summary>
            <nav aria-label="On this page" className="pt-1">
              <SectionLinks sections={sections} />
            </nav>
          </details>
        )}
        <article className="prose-sara min-w-0">
          <ContentBlocks blocks={page.body} />
        </article>
        <aside
          aria-label="More information"
          className="divide-y divide-line rounded-lg border border-line bg-surface px-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
        >
          {showSections && (
            <nav aria-label="Sections" className="hidden py-5 lg:block">
              <h2 className={panelHeading}>On this page</h2>
              <SectionLinks sections={sections} />
            </nav>
          )}
          <nav aria-label="Our policies" className="py-5">
            <h2 className={panelHeading}>Our policies</h2>
            <ul>
              {otherPolicies.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={`${panelLink} block`}>
                    {l.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="py-5">
            <h2 className={panelHeading}>Need help?</h2>
            <a href={`tel:${contact.phoneTel}`} className={`${panelLink} flex items-center gap-3`}>
              <Phone className="h-4 w-4 shrink-0 text-primary" aria-hidden /> {contact.phoneDisplay}
            </a>
            <WhatsAppAnchor message={site.whatsappDefaultMessage} className={`${panelLink} flex items-center gap-3`}>
              <MessageCircle className="h-4 w-4 shrink-0 text-whatsapp" aria-hidden /> Chat on WhatsApp
            </WhatsAppAnchor>
            <a href={`mailto:${contact.email}`} className={`${panelLink} flex items-center gap-3`}>
              <Mail className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 break-all">{contact.email}</span>
            </a>
          </div>
        </aside>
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
