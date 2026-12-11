import { goldRateBooking } from '@/config/schemes';
import { pageMetadata } from '@/lib/seo/metadata';
import { SchemeInfoPage } from '@/components/schemes/SchemeInfoPage';

export const metadata = pageMetadata({
  title: 'Gold Rate Booking',
  description: goldRateBooking.subtitle,
  path: '/schemes/gold-rate-booking',
});

export default function GoldRateBookingPage() {
  return <SchemeInfoPage scheme={goldRateBooking} />;
}
