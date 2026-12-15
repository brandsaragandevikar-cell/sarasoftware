import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCategories, getCategory, getProducts } from '@/lib/api/catalog';
import { pageMetadata } from '@/lib/seo/metadata';
import { site } from '@/config/site';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ProductListing, listingParams } from '@/components/catalog/ProductListing';

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) return { title: 'Category not found', robots: { index: false } };
  return pageMetadata({
    title: `${category.name} Jewellery`,
    description: category.description ?? `Explore ${category.name.toLowerCase()} designs at ${site.name}, ${site.city}. BIS hallmarked gold and certified diamonds.`,
    path: `/category/${category.slug}`,
    image: category.image,
  });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const category = await getCategory(slug);
  if (!category) notFound();
  const sp = listingParams(await searchParams);
  const result = await getProducts({ categoryId: category.id, categoryIds: category.sourceIds, page: sp.page, sort: sp.sort, metal: sp.metal, purity: sp.purity });

  return (
    <>
      <PageHeader
        title={`${category.name} Jewellery`}
        description={category.description}
        crumbs={[{ name: 'Jewellery', href: '/search' }, { name: category.name }]}
      />
      <Container className="section-y">
        <ProductListing
          result={result}
          basePath={`/category/${category.slug}`}
          params={{ metal: sp.metal, purity: sp.purity, sort: sp.sort, page: sp.page > 1 ? String(sp.page) : undefined }}
          emptyTitle={`${category.name} designs coming soon`}
        />
      </Container>
    </>
  );
}
