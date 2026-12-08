import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Image from 'next/image';
import { Clock, Mail, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import { getBranchBySlug, getBranches } from '@/lib/api/stores';
import { pageMetadata } from '@/lib/seo/metadata';
import { branchJsonLd } from '@/lib/seo/jsonld';
import { site } from '@/config/site';
import { getWebsiteContent } from '@/lib/api/website';
import { Container, PageHeader, Section, SectionHeading } from '@/components/layout/primitives';
import { JsonLd } from '@/components/common/JsonLd';
import { BookAppointmentForm } from '@/components/forms';
import { OfferCard } from '@/components/cards';
import { buttonClasses } from '@/components/ui';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getBranches()).map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const branch = await getBranchBySlug(slug);
  if (!branch) return { title: 'Showroom not found', robots: { index: false } };
  const place = [branch.name, branch.city ?? site.city].join(', ');
  return pageMetadata({
    title: `Jewellery Showroom: ${place}`,
    description: branch.description?.slice(0, 155) ?? `Visit ${site.name} at ${[branch.address, branch.city].filter(Boolean).join(', ') || place}. Gold, diamond and bridal jewellery. Call or WhatsApp for directions.`,
    path: `/stores/${branch.slug}`,
    ...(branch.image ? { image: branch.image } : {}),
  });
}

export default async function StorePage({ params }: Props) {
  const { slug } = await params;
  const [branch, branches, content] = await Promise.all([getBranchBySlug(slug), getBranches(), getWebsiteContent()]);
  if (!branch) notFound();
  const address = [branch.address, branch.city].filter(Boolean).join(', ');
  const hasCoords = branch.latitude !== undefined && branch.longitude !== undefined;
  const mapQuery = hasCoords
    ? `${branch.latitude},${branch.longitude}`
    : encodeURIComponent([site.name, branch.name, address].filter(Boolean).join(', '));
  const directionsUrl = branch.mapUrl ?? `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;
  const phone = branch.phone ? branch.phone.replace(/\D/g, '').slice(-10) : undefined;
  const branchOffers = content.offers.slice(0, 3);

  return (
    <>
      <JsonLd data={branchJsonLd(branch)} />
      <PageHeader
        title={`${site.shortName} ${branch.name}`}
        description={`Jewellery showroom in ${branch.city ?? site.city}`}
        crumbs={[{ name: 'Our Stores', href: '/stores' }, { name: branch.name }]}
      />
      <Container className="section-y">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-5">
            {branch.image && (
              <div className="relative aspect-[16/9] overflow-hidden rounded-lg border border-line">
                <Image src={branch.image} alt={`${site.shortName} ${branch.name} showroom`} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" priority />
              </div>
            )}
            {branch.description && <p className="whitespace-pre-line text-ink-soft">{branch.description}</p>}
            {address && (
              <p className="flex gap-3 text-ink-soft">
                <MapPin className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden /> {address}
              </p>
            )}
            {phone && (
              <p className="flex gap-3 text-ink-soft">
                <Phone className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <a href={`tel:+91${phone}`} className="hover:text-primary">+91 {phone}</a>
              </p>
            )}
            {branch.email && (
              <p className="flex gap-3 text-ink-soft">
                <Mail className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <a href={`mailto:${branch.email}`} className="hover:text-primary">{branch.email}</a>
              </p>
            )}
            {branch.openingHours ? (
              <div className="flex gap-3 text-ink-soft">
                <Clock className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
                <p className="whitespace-pre-line">{branch.openingHours}</p>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">Please call or WhatsApp us to confirm today’s opening hours.</p>
            )}
            <div className="flex flex-wrap gap-3">
              {phone && (
                <a href={`tel:+91${phone}`} className={buttonClasses('outline')}>
                  <Phone className="h-4 w-4" aria-hidden /> Call
                </a>
              )}
              <WhatsAppAnchor number={branch.whatsapp} message={`Hello, I would like to visit your ${branch.name} showroom.`} className={buttonClasses('whatsapp')}>
                <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
              </WhatsAppAnchor>
              <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses('primary')}>
                <Navigation className="h-4 w-4" aria-hidden /> Get Directions
              </a>
            </div>
            <div className="overflow-hidden rounded-lg border border-line">
              <iframe title={`Map of ${branch.name}`} src={`https://www.google.com/maps?q=${mapQuery}&output=embed`} className="h-[320px] w-full" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-6 shadow-card">
            <h2 className="text-xl">Book a visit to this showroom</h2>
            <p className="mb-5 mt-1 text-sm text-ink-soft">Choose a date and time; we will confirm on WhatsApp or by phone.</p>
            <BookAppointmentForm branches={branches.map((b) => b.name)} defaultBranch={branch.name} />
          </div>
        </div>
      </Container>
      {branchOffers.length > 0 && (
        <Section tone="tint">
          <SectionHeading title="Offers & Schemes" />
          <div className="grid gap-5 md:grid-cols-3">
            {branchOffers.map((o) => (
              <OfferCard key={o.title} offer={o} />
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
