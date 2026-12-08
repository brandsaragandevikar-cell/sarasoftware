import { Mail, MessageCircle, Phone } from 'lucide-react';
import { getBranches } from '@/lib/api/stores';
import { pageMetadata } from '@/lib/seo/metadata';
import { site } from '@/config/site';
import { getWebsiteContent } from '@/lib/api/website';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ContactForm } from '@/components/forms';
import { BranchCard } from '@/components/cards';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: 'Contact Us',
  description: `Contact ${site.name}, ${site.city}: phone, WhatsApp, email and showroom addresses.`,
  path: '/contact',
});

type Props = { searchParams: Promise<{ topic?: string }> };

export default async function ContactPage({ searchParams }: Props) {
  const [branches, { topic }, { contact }] = await Promise.all([getBranches(), searchParams, getWebsiteContent()]);
  return (
    <>
      <PageHeader title="Contact Us" description="We would love to hear from you." crumbs={[{ name: 'Contact' }]} />
      <Container className="section-y grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="rounded-lg border border-line bg-surface p-6 shadow-card sm:p-8">
          <h2 className="mb-5 text-xl">Send us a message</h2>
          <ContactForm topic={topic?.slice(0, 40)} />
        </div>
        <aside className="space-y-4">
          <a href={`tel:${contact.phoneTel}`} className="flex items-center gap-3 rounded-lg bg-tint p-5 hover:text-primary">
            <Phone className="h-5 w-5 text-primary" aria-hidden /> {contact.phoneDisplay}
          </a>
          <WhatsAppAnchor message={site.whatsappDefaultMessage} className="flex items-center gap-3 rounded-lg bg-tint p-5 hover:text-primary">
            <MessageCircle className="h-5 w-5 text-whatsapp" aria-hidden /> Chat on WhatsApp
          </WhatsAppAnchor>
          <a href={`mailto:${contact.email}`} className="flex items-center gap-3 rounded-lg bg-tint p-5 hover:text-primary">
            <Mail className="h-5 w-5 text-primary" aria-hidden /> {contact.email}
          </a>
        </aside>
      </Container>
      {branches.length > 0 && (
        <Container className="pb-16">
          <h2 className="mb-6 text-2xl">Our Showrooms</h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {branches.map((b) => (
              <BranchCard key={b.slug} branch={b} />
            ))}
          </div>
        </Container>
      )}
    </>
  );
}
