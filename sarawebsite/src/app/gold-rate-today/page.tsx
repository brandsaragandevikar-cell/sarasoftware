import { getMetalRates } from '@/lib/api/stores';
import { pageMetadata } from '@/lib/seo/metadata';
import { site } from '@/config/site';
import { Container, PageHeader } from '@/components/layout/primitives';
import { GoldRateWidget } from '@/components/common/GoldRateWidget';
import { ButtonLink } from '@/components/ui';

export const revalidate = 600;

export const metadata = pageMetadata({
  title: `Gold Rate Today in ${site.city}`,
  description: `Today’s 24K, 22K and 18K gold rate per 10 gram and silver rate per kg at ${site.name}, ${site.city}.`,
  path: '/gold-rate-today',
});

export default async function GoldRatePage() {
  const rates = await getMetalRates();
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  return (
    <>
      <PageHeader title={`Gold & Silver Rate Today in ${site.city}`} description={`Rates as on ${today}.`} crumbs={[{ name: 'Gold Rate Today' }]} />
      <Container className="section-y grid gap-8 lg:grid-cols-[1fr_360px]">
        <GoldRateWidget rates={rates} />
        <aside className="rounded-lg border border-line bg-tint p-6">
          <h2 className="text-xl">How is jewellery priced?</h2>
          <p className="mt-2 text-sm text-ink-soft">
            The final price depends on the metal rate, the exact weight, purity, stones and craftsmanship of each piece, plus GST.
            Ask us for today’s price of any design.
          </p>
          <ButtonLink href="/contact?topic=price" className="mt-5">Ask for a price</ButtonLink>
        </aside>
      </Container>
    </>
  );
}
