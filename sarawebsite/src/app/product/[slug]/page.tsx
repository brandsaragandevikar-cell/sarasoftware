import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, CalendarCheck, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { site } from '@/config/site';
import { getWebsiteContent } from '@/lib/api/website';
import { getProduct, getProducts, getRelatedProducts } from '@/lib/api/catalog';
import { pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl, faqJsonLd, productJsonLd } from '@/lib/seo/jsonld';
import { formatWeight } from '@/lib/utils/format';
import { Breadcrumb, Container, Section, SectionHeading } from '@/components/layout/primitives';
import { ProductGallery } from '@/components/slider/ProductGallery';
import { ProductSlider } from '@/components/slider';
import { ProductInquiryForm } from '@/components/forms';
import { WishlistButton } from '@/components/common/WishlistButton';
import { RegisterProduct } from '@/components/common/ProductContext';
import { JsonLd } from '@/components/common/JsonLd';
import { Accordion, Badge, ButtonLink, buttonClasses } from '@/components/ui';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';
import { metalWithPurity, purityLabel } from '@/lib/utils/purity';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

// Pre-render the newest products at build time; others render on first visit and are then cached.
export async function generateStaticParams() {
  const { items } = await getProducts({ limit: 40, sort: 'newest' });
  return items.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: 'Jewellery not found', robots: { index: false } };
  const desc =
    product.shortDescription ??
    `${product.name}${product.purity || product.metal ? ` in ${metalWithPurity(product.metal, product.purity)}` : ''} from ${site.name}, ${site.city}. Ask for today’s price on WhatsApp.`;
  return pageMetadata({ title: product.name, description: desc, path: `/product/${product.slug}`, image: product.images[0]?.url });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const related = await getRelatedProducts(product.slug);

  const url = absoluteUrl(`/product/${product.slug}`);
  const specs: [string, string | undefined][] = [
    ['SKU', product.sku || undefined],
    ['Metal', product.metal],
    ['Purity', purityLabel(product.purity, product.metal)],
    ['Gross weight', formatWeight(product.grossWeight)],
    ['Net weight', formatWeight(product.netWeight)],
    ['Stone weight', formatWeight(product.stoneWeight)],
    ['Diamond', product.diamondWeightCt ? `${product.diamondWeightCt} ct` : product.hasDiamond ? 'Yes' : undefined],
    ['Category', product.category?.name],
    ['Collection', product.collection?.name],
  ];
  const waMessage = `Hello, I would like to know the price of:\n${product.name}${product.sku ? ` (SKU: ${product.sku})` : ''}\n${url}`;
  const crumbs = [
    ...(product.category ? [{ name: product.category.name, href: `/category/${product.category.slug}` }] : [{ name: 'Jewellery', href: '/search' }]),
    { name: product.name },
  ];
  const { faqs } = await getWebsiteContent();
  const productFaqs = faqs.filter((f) => ['Pricing', 'Purity', 'Shopping'].includes(f.category ?? ''));

  return (
    <>
      <JsonLd data={productFaqs.length ? [productJsonLd(product), faqJsonLd(productFaqs)] : productJsonLd(product)} />
      <RegisterProduct name={product.name} sku={product.sku} />
      <Container>
        <Breadcrumb items={crumbs} />
      </Container>

      <Container className="pb-12 lg:pb-16">
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <ProductGallery images={product.images} name={product.name} />

          <div>
            <div className="flex flex-wrap gap-2">
              {product.isNew && <Badge>New Arrival</Badge>}
              {product.isFeatured && <Badge tone="gold">Featured</Badge>}
              {product.isHallmarked && (
                <Badge tone="muted">
                  <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden /> BIS Hallmarked
                </Badge>
              )}
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl">{product.name}</h1>
            {product.shortDescription && <p className="mt-3 text-ink-soft">{product.shortDescription}</p>}

            <div className="mt-6 rounded-lg border border-line bg-tint p-5">
              <p className="text-sm text-ink-muted">Price</p>
              <p className="mt-1 font-heading text-2xl text-primary">{site.priceLabel}</p>
              <p className="mt-1 text-xs text-ink-muted">Prices change daily with the metal rate. Ask us for today’s price.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <WhatsAppAnchor message={waMessage} className={buttonClasses('whatsapp')}>
                  <MessageCircle className="h-4 w-4" aria-hidden /> Ask on WhatsApp
                </WhatsAppAnchor>
                <ButtonLink href={`/book-appointment?product=${encodeURIComponent(product.name)}`} variant="outline">
                  <CalendarCheck className="h-4 w-4" aria-hidden /> Book a Visit
                </ButtonLink>
                <WishlistButton
                  withLabel
                  item={{ slug: product.slug, name: product.name, sku: product.sku, image: product.images[0]?.url, meta: metalWithPurity(product.metal, product.purity) }}
                />
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {specs
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="border-b border-line pb-2">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd className="font-medium text-ink">
                      {k === 'Category' && product.category ? (
                        <Link href={`/category/${product.category.slug}`} className="hover:text-primary">
                          {v}
                        </Link>
                      ) : k === 'Collection' && product.collection ? (
                        <Link href={`/collections/${product.collection.slug}`} className="hover:text-primary">
                          {v}
                        </Link>
                      ) : (
                        v
                      )}
                    </dd>
                  </div>
                ))}
            </dl>

            {product.isHallmarked && (
              <p className="mt-5 flex gap-2 text-sm text-ink-soft">
                <BadgeCheck className="h-5 w-5 shrink-0 text-success" aria-hidden />
                BIS hallmarked with HUID. Verify any hallmarked piece on the BIS CARE app.
              </p>
            )}

            {product.branches.length > 0 && (
              <div className="mt-5">
                <h2 className="font-body text-sm font-semibold uppercase tracking-wide text-ink">Available at</h2>
                <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                  {product.branches.map((b) => (
                    <li key={b.name} className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-ink-soft">
                      <MapPin className="h-3.5 w-3.5" aria-hidden /> {b.name}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {product.description && (
              <div className="mt-6">
                <h2 className="text-xl">Description</h2>
                <p className="mt-2 whitespace-pre-line text-sm text-ink-soft">{product.description}</p>
              </div>
            )}

            <div className="mt-8 rounded-lg border border-line bg-surface p-5 shadow-card">
              <h2 className="text-xl">Send an inquiry</h2>
              <p className="mb-4 mt-1 text-sm text-ink-soft">Get today’s price, size options and more photos.</p>
              <ProductInquiryForm productName={product.name} productSku={product.sku} productUrl={url} />
            </div>
          </div>
        </div>
      </Container>

      {related.length > 0 && (
        <Section tone="muted">
          <SectionHeading title="You May Also Like" />
          <ProductSlider products={related} ariaLabel="Related jewellery" />
        </Section>
      )}

      {productFaqs.length > 0 && (
        <Section>
          <SectionHeading title="Frequently Asked Questions" />
          <div className="mx-auto max-w-3xl">
            <Accordion items={productFaqs} />
          </div>
        </Section>
      )}
    </>
  );
}
