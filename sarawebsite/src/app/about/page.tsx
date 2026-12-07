import { contentPages } from '@/config/site';
import { pageMetadata } from '@/lib/seo/metadata';
import { ContentPageView } from '@/components/common/ContentPage';

export const metadata = pageMetadata({
  title: contentPages['about'].title,
  description: contentPages['about'].description,
  path: '/about',
});

export default function Page() {
  return <ContentPageView slug="about" />;
}
