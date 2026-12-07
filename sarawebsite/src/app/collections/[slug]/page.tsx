import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getCollection, getCollections, getProducts } from '@/lib/api/catalog';
import { pageMetadata } from '@/lib/seo/metadata';
import { site } from '@/config/site';
import { Breadcrumb, Container } from '@/components/layout/primitives';
import { ProductListing, listingParams } from '@/components/catalog/ProductListing';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateStaticParams() {
  return (await getCollections()).map((c) => ({ slug: c.slug }));
}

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
  const sp = listingParams(await searchParams);
  const result = await getProducts({ collectionId: collection.id, page: sp.page, sort: sp.sort, metal: sp.metal, purity: sp.purity });

  return (
    <>
      <div className="relative overflow-hidden bg-primary-dark">
        {collection.image && (
          <Image src={collection.image} alt="" fill priority sizes="100vw" className="object-cover opacity-40" />
        )}
        <Container className="relative py-12 text-on-dark lg:py-20">
          <div className="text-on-dark-muted [&_a:hover]:text-gold-light [&_span]:text-on-dark-muted">
            <Breadcrumb items={[{ name: 'Collections', href: '/collections' }, { name: collection.name }]} />
          </div>
          <h1 className="text-3xl text-on-dark sm:text-[length:var(--fs-3xl)]">{collection.name}</h1>
          {collection.description && <p className="mt-4 max-w-2xl text-on-dark-muted">{collection.description}</p>}
        </Container>
      </div>
      <Container className="section-y">
        <ProductListing
          result={result}
          basePath={`/collections/${collection.slug}`}
          params={{ metal: sp.metal, purity: sp.purity, sort: sp.sort, page: sp.page > 1 ? String(sp.page) : undefined }}
          emptyTitle={`${collection.name} designs coming soon`}
        />
      </Container>
    </>
  );
}
