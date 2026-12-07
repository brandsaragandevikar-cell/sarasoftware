import { contentPages } from '@/config/site';
import { pageMetadata } from '@/lib/seo/metadata';
import { ContentPageView } from '@/components/common/ContentPage';

export const metadata = pageMetadata({
  title: contentPages['terms'].title,
  description: contentPages['terms'].description,
  path: '/terms',
});

export default function Page() {
  return <ContentPageView slug="terms" />;
}
