import { getCollections } from '@/lib/api/catalog';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { CollectionCard } from '@/components/cards';
import { ButtonLink, EmptyState } from '@/components/ui';

export const revalidate = 300;

export const metadata = pageMetadata({
  title: 'Jewellery Collections',
  description: 'Bridal, festive, daily-wear and heritage jewellery collections from SARA Gandevikar Jewellers, Vadodara.',
  path: '/collections',
});

export default async function CollectionsPage() {
  const collections = await getCollections();
  return (
    <>
      <PageHeader title="Our Collections" description="Thoughtfully curated jewellery for every celebration." crumbs={[{ name: 'Collections' }]} />
      <Container className="section-y">
        {collections.length === 0 ? (
          <EmptyState
            title="Collections are coming soon"
            description="Visit a showroom to explore bridal, festive and everyday designs."
            action={<ButtonLink href="/book-appointment">Book a Visit</ButtonLink>}
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {collections.map((c) => (
              <CollectionCard key={c.slug} collection={c} />
            ))}
          </div>
        )}
      </Container>
    </>
  );
}
