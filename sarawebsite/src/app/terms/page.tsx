import { contentRoute } from '@/components/common/ContentPage';

// Content comes from CMS > Website > Pages (slug "terms"), with the built-in text as fallback.
export const revalidate = 300;

const route = contentRoute('terms');
export const generateMetadata = route.generateMetadata;
export default route.Page;
