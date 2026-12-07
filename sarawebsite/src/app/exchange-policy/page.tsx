import { contentPages } from '@/config/site';
import { pageMetadata } from '@/lib/seo/metadata';
import { ContentPageView } from '@/components/common/ContentPage';

export const metadata = pageMetadata({
  title: contentPages['exchange-policy'].title,
  description: contentPages['exchange-policy'].description,
  path: '/exchange-policy',
});

export default function Page() {
  return <ContentPageView slug="exchange-policy" />;
}
