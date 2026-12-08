import { getWebsiteContent } from '@/lib/api/website';
import { pageMetadata } from '@/lib/seo/metadata';
import { faqJsonLd } from '@/lib/seo/jsonld';
import { Container, PageHeader } from '@/components/layout/primitives';
import { JsonLd } from '@/components/common/JsonLd';
import { Accordion } from '@/components/ui';

export const metadata = pageMetadata({
  title: 'Frequently Asked Questions',
  description: 'Answers about hallmarking, pricing, custom designs and showroom visits at SARA Gandevikar Jewellers.',
  path: '/faq',
});

export const revalidate = 300;

export default async function FaqPage() {
  const { faqs } = await getWebsiteContent();
  return (
    <>
      <JsonLd data={faqJsonLd(faqs)} />
      <PageHeader title="Frequently Asked Questions" crumbs={[{ name: 'FAQs' }]} />
      <Container className="section-y max-w-3xl">
        <Accordion items={faqs} />
      </Container>
    </>
  );
}
