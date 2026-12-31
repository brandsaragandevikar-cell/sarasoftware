import type { Metadata } from 'next';
import { searchProducts } from '@/lib/api/catalog';
import { site } from '@/config/site';
import { parseListingQuery, type ListingQuery } from '@/lib/catalog/listing-query';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ProductListing } from '@/components/catalog/ProductListing';
import { StickySearch } from '@/components/catalog/StickySearch';
import { titleCase } from '@/lib/utils/format';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const listTitle = (query: ListingQuery) => (query.metal.length === 1 ? `${titleCase(query.metal[0])} Jewellery` : 'All Jewellery');

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = parseListingQuery(await searchParams, site.showPriceFilter);
  const title = query.q ? `Search: ${query.q}` : listTitle(query);
  // Search results are not indexed; the canonical points to the unfiltered listing.
  return pageMetadata({ title, path: '/search', noIndex: Boolean(query.q) });
}

export default async function SearchPage({ searchParams }: Props) {
  const query = parseListingQuery(await searchParams, site.showPriceFilter);
  const result = await searchProducts(query);
  const title = query.q ? `Results for “${query.q}”` : listTitle(query);

  return (
    <>
      <PageHeader title={title} crumbs={[{ name: query.q ? 'Search' : 'Jewellery' }]} />
      <StickySearch words={query.q} />
      <Container className="pb-12 pt-6 lg:pb-20 lg:pt-8">
        <ProductListing
          result={result}
          basePath="/search"
          query={query}
          emptyTitle={query.q ? 'No matching jewellery found' : 'Designs coming soon'}
        />
      </Container>
    </>
  );
}
