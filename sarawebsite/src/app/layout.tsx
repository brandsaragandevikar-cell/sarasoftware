import type { Metadata } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: 'SARA | Royal Heritage Jewellery - Coming Soon',
  description:
    'Experience centuries of royal craftsmanship, 22K/18K hallmark gold, certified natural diamonds, and antique bridal jewels. SARA Royal Heritage Jewellery online boutique launching soon.',
  keywords: [
    'SARA Jewellery',
    'Royal Heritage Jewellery',
    'Gold Jewellery Vadodara',
    'Diamond Jewellery',
    'Antique Gold',
    'Bridal Jewellery',
    '22K 916 Hallmark Gold',
    'Gold SIP Scheme',
  ],
  authors: [{ name: 'SARA Royal Heritage Jewellery' }],
  metadataBase: new URL('https://sarajewels.com'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'SARA | Royal Heritage Jewellery - Coming Soon',
    description:
      'Immerse in timeless royal elegance. Handcrafted 22K hallmark gold and certified diamonds online boutique.',
    url: 'https://sarajewels.com',
    siteName: 'SARA Royal Heritage Jewellery',
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SARA | Royal Heritage Jewellery - Coming Soon',
    description: 'Online Boutique Launching Soon. Experience Timeless Royal Elegance.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-[#0D0B0A] text-[#EAE5D9] text-[14px] antialiased min-h-screen selection:bg-[#D4AF37] selection:text-black">
        {children}
      </body>
    </html>
  );
}
