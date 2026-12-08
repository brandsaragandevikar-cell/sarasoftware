import Image from 'next/image';
import Link from 'next/link';
import { getWebsiteContent } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { EmptyState, buttonClasses } from '@/components/ui';

export const metadata = pageMetadata({
  title: 'Offers & Gold Savings Schemes',
  description: 'Current offers and gold savings schemes at SARA Gandevikar Jewellers, Vadodara.',
  path: '/offers',
});

export const revalidate = 300;

export default async function OffersPage() {
  const active = (await getWebsiteContent()).offers;
  return (
    <>
      <PageHeader title="Offers & Schemes" description="Save smartly towards the jewellery you love." crumbs={[{ name: 'Offers' }]} />
      <Container className="section-y space-y-10">
        {active.length === 0 && <EmptyState title="No active offers right now" description="Check back soon or ask us on WhatsApp about current schemes." />}
        {active.map((o) => (
          <article key={o.title} className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
            <div className="relative aspect-[1920/780]">
              <Image src={o.image} alt={o.alt} fill sizes="(min-width:1280px) 1280px, 100vw" className="object-cover" />
            </div>
            <div className="grid gap-4 p-6 md:grid-cols-[1fr_auto] md:items-center">
              <div>
                <h2 className="text-2xl">{o.title}</h2>
                <p className="mt-2 text-ink-soft">{o.description}</p>
                {o.terms && <p className="mt-2 text-xs text-ink-muted">Terms: {o.terms}</p>}
              </div>
              {o.href &&
                (o.href.startsWith('/') ? (
                  <Link href={o.href} className={buttonClasses('primary')}>
                    Ask about this
                  </Link>
                ) : (
                  <a href={o.href} target="_blank" rel="noopener noreferrer" className={buttonClasses('primary')}>
                    Know more
                  </a>
                ))}
            </div>
          </article>
        ))}
      </Container>
    </>
  );
}
