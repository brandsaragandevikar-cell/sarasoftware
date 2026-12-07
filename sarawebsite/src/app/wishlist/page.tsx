import { pageMetadata } from '@/lib/seo/metadata';
import { PageHeader, Container } from '@/components/layout/primitives';
import { WishlistView } from './WishlistView';

export const metadata = pageMetadata({ title: 'My Wishlist', path: '/wishlist', noIndex: true });

export default function WishlistPage() {
  return (
    <>
      <PageHeader title="My Wishlist" description="Designs you have saved on this device." crumbs={[{ name: 'Wishlist' }]} />
      <Container className="section-y">
        <WishlistView />
      </Container>
    </>
  );
}
