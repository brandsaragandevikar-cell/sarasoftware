import type { Metadata } from 'next';
import { getProducts } from '@/lib/api/catalog';
import { pageMetadata } from '@/lib/seo/metadata';
import { Container, PageHeader } from '@/components/layout/primitives';
import { ProductListing, listingParams } from '@/components/catalog/ProductListing';
import { SearchBar } from '@/components/layout/SearchBar';
import { titleCase } from '@/lib/utils/format';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const sp = listingParams(await searchParams);
  const title = sp.q ? `Search: ${sp.q}` : sp.metal ? `${titleCase(sp.metal)} Jewellery` : 'All Jewellery';
  // Search results are not indexed; the canonical points to the unfiltered listing.
  return pageMetadata({ title, path: '/search', noIndex: Boolean(sp.q) });
}

export default async function SearchPage({ searchParams }: Props) {
  const sp = listingParams(await searchParams);
  const result = await getProducts({ search: sp.q, page: sp.page, sort: sp.sort, metal: sp.metal, purity: sp.purity });
  const title = sp.q ? `Results for “${sp.q}”` : sp.metal ? `${titleCase(sp.metal)} Jewellery` : 'All Jewellery';

  return (
    <>
      <PageHeader title={title} crumbs={[{ name: sp.q ? 'Search' : 'Jewellery' }]} />
      <Container className="section-y">
        <div className="mb-8 max-w-xl">
          <SearchBar />
        </div>
        <ProductListing
          result={result}
          basePath="/search"
          params={{ q: sp.q, metal: sp.metal, purity: sp.purity, sort: sp.sort, page: sp.page > 1 ? String(sp.page) : undefined }}
          emptyTitle={sp.q ? 'No matching jewellery found' : 'Designs coming soon'}
        />
      </Container>
    </>
  );
}
