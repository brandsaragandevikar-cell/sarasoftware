import { contentPages } from '@/config/site';
import { pageMetadata } from '@/lib/seo/metadata';
import { ContentPageView } from '@/components/common/ContentPage';

export const metadata = pageMetadata({
  title: contentPages['privacy-policy'].title,
  description: contentPages['privacy-policy'].description,
  path: '/privacy-policy',
});

export default function Page() {
  return <ContentPageView slug="privacy-policy" />;
}
