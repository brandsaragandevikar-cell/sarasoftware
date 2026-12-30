import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, CalendarCheck, MapPin, MessageCircle, ShieldCheck } from 'lucide-react';
import { site } from '@/config/site';
import { getProduct, getProducts, getProductSections } from '@/lib/api/catalog';
import { pageMetadata } from '@/lib/seo/metadata';
import { absoluteUrl, productJsonLd } from '@/lib/seo/jsonld';
import { formatWeight } from '@/lib/utils/format';
import { decodeSlug, productHref } from '@/lib/utils/urls';
import { Breadcrumb, Container, Section, SectionHeading } from '@/components/layout/primitives';
import { ProductGallery } from '@/components/slider/ProductGallery';
import { ProductSlider } from '@/components/slider';
import { WishlistButton } from '@/components/common/WishlistButton';
import { RegisterProduct } from '@/components/common/ProductContext';
import { JsonLd } from '@/components/common/JsonLd';
import { Badge, ButtonLink, buttonClasses } from '@/components/ui';
import { WhatsAppAnchor } from '@/components/common/SiteSettings';
import { metalWithPurity, purityLabel } from '@/lib/utils/purity';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

// Pre-render the newest products at build time; others render on first visit and are then cached.
export async function generateStaticParams() {
  const { items } = await getProducts({ limit: 40, sort: 'newest' });
  // Slugs with "&" or "/" need encoding, so those pages are always made on the first visit
  return items.filter((p) => encodeURIComponent(p.slug) === p.slug).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getProduct(decodeSlug((await params).slug));
  if (!product) return { title: 'Jewellery not found', robots: { index: false } };
  const desc =
    product.shortDescription ??
    `${product.name}${product.purity || product.metal ? ` in ${metalWithPurity(product.metal, product.purity)}` : ''} from ${site.name}, ${site.city}. Ask for today’s price on WhatsApp.`;
  return pageMetadata({ title: product.name, description: desc, path: productHref(product.slug), image: product.images[0]?.url });
}

export default async function ProductPage({ params }: Props) {
  const product = await getProduct(decodeSlug((await params).slug));
  if (!product) notFound();
  const { similar, boughtTogether, alsoLike } = await getProductSections(product.slug);

  const url = absoluteUrl(productHref(product.slug));
  const specs: [string, string | undefined][] = [
    ['Metal', product.metal],
    ['Purity', purityLabel(product.purity, product.metal)],
    ['Gross weight', formatWeight(product.grossWeight)],
    ['Net metal weight', formatWeight(product.netWeight)],
    ['Diamond weight', product.diamondWeightCt ? `${product.diamondWeightCt} ct` : product.hasDiamond ? 'Yes' : undefined],
    ['Stone weight', formatWeight(product.stoneWeight)],
    ...product.attributes.map((a): [string, string] => [a.label, a.value]),
    ['Hallmark', product.isHallmarked ? 'BIS, with HUID' : undefined],
    ['Brand', product.brand],
    ['Category', product.category?.name],
    ['Collection', product.collection?.name],
    ['Product code', product.sku || undefined],
  ];
  const waMessage = `Hello, I would like to know the price of:\n${product.name}${product.sku ? ` (SKU: ${product.sku})` : ''}\n${url}`;
  const crumbs = [
    ...(product.category ? [{ name: product.category.name, href: `/category/${product.category.slug}` }] : [{ name: 'Jewellery', href: '/search' }]),
    { name: product.name },
  ];
  // Only sections with real products are shown
  const sections = [
    { title: 'Similar Products', products: similar },
    { title: 'Frequently Bought Together', products: boughtTogether },
    { title: 'You May Also Like', products: alsoLike },
  ].filter((s) => s.products.length > 0);

  return (
    <>
      <JsonLd data={productJsonLd(product)} />
      <RegisterProduct name={product.name} sku={product.sku} />
      <Container>
        <Breadcrumb items={crumbs} />
      </Container>

      <Container className="pb-12 lg:pb-16">
        {/* Desktop: the photos stay in view while longer details scroll past them */}
        <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-12">
          <div className="min-w-0 lg:sticky lg:top-[calc(var(--header-height-compact)+1.5rem)]">
            <ProductGallery images={product.images} name={product.name} />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              {product.isNew && <Badge>New Arrival</Badge>}
              {product.isFeatured && <Badge variant="gold">Featured</Badge>}
              {product.soldOut && <Badge variant="muted">Unavailable</Badge>}
              {product.isHallmarked && (
                <Badge variant="muted">
                  <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden /> BIS Hallmarked
                </Badge>
              )}
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl">{product.name}</h1>
            {product.soldOut && (
              <p className="mt-3 rounded-md bg-muted px-4 py-3 text-ink-soft">
                This design is unavailable at our showroom right now. Ask us for similar designs.
              </p>
            )}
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
          </div>
        </div>
      </Container>

      {sections.map((s, i) => (
        <Section key={s.title} tone={i % 2 === 0 ? 'muted' : 'body'}>
          <SectionHeading title={s.title} />
          <ProductSlider products={s.products} ariaLabel={s.title} />
        </Section>
      ))}
    </>
  );
}
