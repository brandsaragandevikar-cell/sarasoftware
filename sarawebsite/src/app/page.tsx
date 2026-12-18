import Image from 'next/image';
import Link from 'next/link';
import { Award, CalendarCheck, Gem, MessageCircle, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { site, whyChooseUs } from '@/config/site';
import { getCollections, getProducts, getStockedCategories } from '@/lib/api/catalog';
import { getBranches, getMetalRates } from '@/lib/api/stores';
import { getWebsiteContent } from '@/lib/api/website';
import { Section, SectionHeading } from '@/components/layout/primitives';
import { HeroSlider, CategorySlider, ProductSlider, Slider } from '@/components/slider';
import { BranchCard, CollectionCard, OfferCard } from '@/components/cards';
import { GoldRateWidget } from '@/components/common/GoldRateWidget';
import { ButtonLink, buttonClasses } from '@/components/ui';
import { CallbackRequestForm } from '@/components/forms';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';

export const revalidate = 300;

const whyIcons = { shield: ShieldCheck, gem: Gem, refresh: RefreshCw, award: Award } as const;

export default async function HomePage() {
  const [categories, collections, newest, featured, rates, branches, content] = await Promise.all([
    getStockedCategories(),
    getCollections(),
    getProducts({ sort: 'newest', limit: 12 }),
    getProducts({ sort: 'featured', limit: 12 }),
    getMetalRates(),
    getBranches(),
    getWebsiteContent(),
  ]);
  const { heroBanners, testimonials } = content;
  const featuredItems = featured.items.filter((p) => p.isFeatured);
  const activeOffers = content.offers;
  const yearsOfTrust = new Date().getFullYear() - site.foundingYear;

  return (
    <>
      <HeroSlider banners={heroBanners} />

      {categories.length > 0 && (
        <Section>
          <SectionHeading eyebrow="Explore" title="Shop by Category" description="Find the perfect piece for every occasion." />
          <CategorySlider categories={categories} />
        </Section>
      )}

      <Section tone={categories.length ? 'muted' : 'body'}>
        <SectionHeading
          eyebrow="Just in"
          title="New Arrivals"
          align="left"
          action={
            newest.items.length > 0 ? (
              <Link href="/search" className="text-sm font-medium text-primary hover:underline">
                View all →
              </Link>
            ) : undefined
          }
        />
        {newest.items.length > 0 ? (
          <ProductSlider products={newest.items} ariaLabel="New arrivals" />
        ) : (
          <div className="grid items-center gap-8 rounded-lg border border-line bg-surface p-6 sm:p-10 lg:grid-cols-2">
            <div>
              <Sparkles className="h-8 w-8 text-gold-text" aria-hidden />
              <h3 className="mt-3 text-2xl">Our online catalogue is coming soon</h3>
              <p className="mt-3 text-ink-soft">
                We are photographing our latest designs. Meanwhile, ask us on WhatsApp for photos of any jewellery you have in mind,
                or visit a showroom.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <WhatsAppAnchor message={site.whatsappDefaultMessage} className={buttonClasses('whatsapp')}>
                  <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp Us
                </WhatsAppAnchor>
                <ButtonLink href="/book-appointment" variant="outline">
                  <CalendarCheck className="h-4 w-4" aria-hidden /> Book a Visit
                </ButtonLink>
              </div>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg">
              <Image src="/images/hero/festive.jpg" alt="Gold necklace on display" fill sizes="(min-width:1024px) 40vw, 100vw" className="object-cover object-right" />
            </div>
          </div>
        )}
      </Section>

      {collections.length > 0 && (
        <Section>
          <SectionHeading eyebrow="Curated" title="Our Collections" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {collections.slice(0, 6).map((c) => (
              <CollectionCard key={c.slug} collection={c} />
            ))}
          </div>
        </Section>
      )}

      {activeOffers.length > 0 && (
        <Section tone="tint">
          <SectionHeading eyebrow="Offers & Schemes" title="Save Smart with SARA" />
          <Slider
            ariaLabel="Offers and schemes"
            arrowsOutside
            slidesPerView={1}
            spaceBetween={20}
            dots
            autoplay
            loop
            breakpoints={{ 768: { slidesPerView: 2 }, 1200: { slidesPerView: 3 } }}
            className="!pb-10"
          >
            {activeOffers.map((o) => (
              <OfferCard key={o.title} offer={o} />
            ))}
          </Slider>
        </Section>
      )}

      {featuredItems.length > 0 && (
        <Section>
          <SectionHeading eyebrow="Customer favourites" title="Featured Jewellery" />
          <ProductSlider products={featuredItems} ariaLabel="Featured jewellery" />
        </Section>
      )}

      <Section tone="muted">
        <div className="grid items-start gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading eyebrow={`${yearsOfTrust}+ years of trust`} title="Why Choose SARA" align="left" />
            <ul className="grid gap-5 sm:grid-cols-2">
              {whyChooseUs.map((w) => {
                const Icon = whyIcons[w.icon];
                return (
                  <li key={w.title} className="rounded-lg border border-line bg-surface p-5">
                    <Icon className="h-7 w-7 text-primary" aria-hidden />
                    <h3 className="mt-3 text-lg">{w.title}</h3>
                    <p className="mt-1 text-sm text-ink-soft">{w.text}</p>
                  </li>
                );
              })}
            </ul>
          </div>
          <GoldRateWidget rates={rates} compact />
        </div>
      </Section>

      {branches.length > 0 && (
        <Section>
          <SectionHeading eyebrow="Visit us" title="Our Showrooms" description={`Experience our jewellery in person across ${site.city}.`} />
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {branches.slice(0, 3).map((b) => (
              <BranchCard key={b.slug} branch={b} />
            ))}
          </div>
          {branches.length > 3 && (
            <div className="mt-8 text-center">
              <ButtonLink href="/stores" variant="outline">
                View all showrooms
              </ButtonLink>
            </div>
          )}
        </Section>
      )}

      {testimonials.length > 0 && (
        <Section tone="tint">
          <SectionHeading eyebrow="Kind words" title="What Our Customers Say" />
          <Slider ariaLabel="Customer testimonials" arrowsOutside dots autoplay loop slidesPerView={1} breakpoints={{ 768: { slidesPerView: 2 }, 1200: { slidesPerView: 3 } }} spaceBetween={20} className="!pb-10">
            {testimonials.map((t) => (
              <figure key={t.name + t.message.slice(0, 20)} className="h-full rounded-lg border border-line bg-surface p-6">
                {t.rating ? (
                  <p className="mb-3 text-gold" aria-label={`Rated ${t.rating} out of 5`}>
                    {'★'.repeat(t.rating)}
                    <span className="text-line">{'★'.repeat(5 - t.rating)}</span>
                  </p>
                ) : null}
                <blockquote className="text-ink-soft">“{t.message}”</blockquote>
                <figcaption className="mt-4 text-sm font-medium text-ink">
                  {t.name}
                  {t.city ? `, ${t.city}` : ''}
                </figcaption>
              </figure>
            ))}
          </Slider>
        </Section>
      )}

      <Section tone="surface">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading
              eyebrow="Need help choosing?"
              title="Request a Callback"
              description="Share your number and our jewellery expert will call you at a convenient time."
              align="left"
            />
          </div>
          <div className="rounded-lg border border-line bg-body p-6 shadow-card">
            <CallbackRequestForm />
          </div>
        </div>
      </Section>
    </>
  );
}
