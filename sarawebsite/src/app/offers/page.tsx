import Image from 'next/image';
import Link from 'next/link';
import { offers } from '@/config/site';
import { isActiveWindow } from '@/lib/utils/format';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { EmptyState, buttonClasses } from '@/components/ui';

export const metadata = pageMetadata({
  title: 'Offers & Gold Savings Schemes',
  description: 'Current offers and gold savings schemes at SARA Gandevikar Jewellers, Vadodara.',
  path: '/offers',
});

export default function OffersPage() {
  const active = offers.filter((o) => isActiveWindow(o.startDate, o.endDate));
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
              {o.href && (
                <Link href={o.href} className={buttonClasses('primary')}>
                  Ask about this
                </Link>
              )}
            </div>
          </article>
        ))}
      </Container>
    </>
  );
}
