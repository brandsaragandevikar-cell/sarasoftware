import { getBranches } from '@/lib/api/stores';
import { pageMetadata } from '@/lib/seo/metadata';
import { branchJsonLd } from '@/lib/seo/jsonld';
import { site } from '@/config/site';
import { getWebsiteContent } from '@/lib/api/website';
import { Container, PageHeader } from '@/components/layout/primitives';
import { BranchCard } from '@/components/cards';
import { JsonLd } from '@/components/common/JsonLd';
import { EmptyState, ButtonLink } from '@/components/ui';

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: `Jewellery Showrooms in ${site.city}`,
  description: `Find SARA Gandevikar Jewellers showrooms in ${site.city}: addresses, phone numbers and directions.`,
  path: '/stores',
});

type Props = { searchParams: Promise<{ city?: string }> };

export default async function StoresPage({ searchParams }: Props) {
  const [branches, { contact }] = await Promise.all([getBranches(), getWebsiteContent()]);
  const { city } = await searchParams;
  const cities = [...new Set(branches.map((b) => b.city).filter(Boolean))] as string[];
  const shown = city ? branches.filter((b) => b.city?.toLowerCase() === city.toLowerCase()) : branches;
  const mapQuery = encodeURIComponent(`${site.name} ${site.city}`);

  return (
    <>
      <JsonLd data={branches.map(branchJsonLd)} />
      <PageHeader title="Our Showrooms" description="Visit us to see our jewellery in person. Our team is happy to help." crumbs={[{ name: 'Our Stores' }]} />
      <Container className="section-y">
        {cities.length > 1 && (
          <nav aria-label="Filter by city" className="mb-6 flex flex-wrap gap-2 text-sm">
            <ButtonLink href="/stores" size="sm" variant={!city ? 'primary' : 'outline'}>All</ButtonLink>
            {cities.map((c) => (
              <ButtonLink key={c} href={`/stores?city=${encodeURIComponent(c)}`} size="sm" variant={city?.toLowerCase() === c.toLowerCase() ? 'primary' : 'outline'}>
                {c}
              </ButtonLink>
            ))}
          </nav>
        )}
        {shown.length === 0 ? (
          <EmptyState title="Showroom details coming soon" description={`Call ${contact.phoneDisplay} or WhatsApp us for directions.`} />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((b) => (
              <BranchCard key={b.slug} branch={b} />
            ))}
          </div>
        )}
        <div className="mt-10 overflow-hidden rounded-lg border border-line">
          <iframe
            title={`Map of ${site.name} showrooms`}
            src={`https://www.google.com/maps?q=${mapQuery}&output=embed`}
            className="h-[360px] w-full"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </Container>
    </>
  );
}
