import { suvarnaVruddhi } from '@/config/schemes';
import { pageMetadata } from '@/lib/seo/metadata';
import { SchemeInfoPage } from '@/components/schemes/SchemeInfoPage';

export const metadata = pageMetadata({
  title: 'Sara Suvarna Vruddhi Jewellery Scheme',
  description: suvarnaVruddhi.subtitle,
  path: '/schemes/suvarna-vruddhi',
});

export default function SuvarnaVruddhiPage() {
  return <SchemeInfoPage scheme={suvarnaVruddhi} />;
}
