import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getCollection, searchProducts } from '@/lib/api/catalog';
import { parseListingQuery } from '@/lib/catalog/listing-query';
import { pageMetadata } from '@/lib/seo/metadata';
import { site } from '@/config/site';
import { Breadcrumb, Container } from '@/components/layout/primitives';
import { ProductListing } from '@/components/catalog/ProductListing';
import { StickySearch } from '@/components/catalog/StickySearch';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const collection = await getCollection(slug);
  if (!collection) return { title: 'Collection not found', robots: { index: false } };
  return pageMetadata({
    title: `${collection.name} Collection`,
    description: collection.description ?? `Explore the ${collection.name} collection at ${site.name}, ${site.city}.`,
    path: `/collections/${collection.slug}`,
    image: collection.image,
  });
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const collection = await getCollection(slug);
  if (!collection) notFound();
  const query = parseListingQuery(await searchParams, site.showPriceFilter);
  const result = await searchProducts(query, { collectionId: collection.id });

  return (
    <>
      <div className="relative overflow-hidden bg-primary-dark">
        {collection.image && (
          <>
            <Image src={collection.image} alt="" fill priority sizes="100vw" className="object-cover opacity-60" />
            {/* Keeps the text readable on any photo: dark behind the text, the jewellery visible beside it */}
            <div className="absolute inset-0 bg-linear-to-r from-primary-dark via-primary-dark/80 to-primary-dark/40 sm:via-primary-dark/60 sm:to-transparent" aria-hidden />
          </>
        )}
        <Container className="relative py-12 text-on-dark lg:py-20">
          <div className="text-on-dark-muted [&_a:hover]:text-gold-light [&_nav]:text-on-dark-muted [&_span]:text-on-dark-muted">
            <Breadcrumb items={[{ name: 'Collections', href: '/collections' }, { name: collection.name }]} />
          </div>
          <h1 className="text-3xl text-on-dark sm:text-[length:var(--fs-3xl)]">{collection.name}</h1>
          {collection.description && <p className="mt-4 max-w-2xl text-on-dark-muted">{collection.description}</p>}
        </Container>
      </div>
      <StickySearch />
      <Container className="pb-12 pt-6 lg:pb-20 lg:pt-8">
        <ProductListing
          result={result}
          basePath={`/collections/${collection.slug}`}
          query={query}
          emptyTitle={`${collection.name} designs coming soon`}
        />
      </Container>
    </>
  );
}
