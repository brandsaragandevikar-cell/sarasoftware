import { contentRoute } from '@/components/common/ContentPage';

// Content comes from CMS > Website > Pages (slug "exchange-policy"), with the built-in text as fallback.
export const revalidate = 300;

const route = contentRoute('exchange-policy');
export const generateMetadata = route.generateMetadata;
export default route.Page;
