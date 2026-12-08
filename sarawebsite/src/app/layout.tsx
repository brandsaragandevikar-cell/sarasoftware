import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Script from 'next/script';
import './globals.css';
import { site } from '@/config/site';
import { getCategories, getCollections } from '@/lib/api/catalog';
import { getBranches, getMetalRates } from '@/lib/api/stores';
import { getBlogPosts, getGallery, getWebsiteContent } from '@/lib/api/website';
import { organizationJsonLd, siteUrl, websiteJsonLd } from '@/lib/seo/jsonld';
import { JsonLd } from '@/components/common/JsonLd';
import { Providers } from '@/components/common/Providers';
import { FloatingActions } from '@/components/common/FloatingActions';
import { TopBar } from '@/components/layout/TopBar';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { buildCategoryTree, type NavData } from '@/components/layout/nav';

// Self-hosted fonts through next/font: no layout shift, no request to Google at runtime.
const playfair = localFont({
  src: [
    { path: '../fonts/playfair-display-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/playfair-display-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../fonts/playfair-display-latin-700-normal.woff2', weight: '700', style: 'normal' },
    { path: '../fonts/playfair-display-latin-500-italic.woff2', weight: '500', style: 'italic' },
  ],
  variable: '--font-playfair',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
});

const poppins = localFont({
  src: [
    { path: '../fonts/poppins-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../fonts/poppins-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../fonts/poppins-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-poppins',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${site.name} | Gold & Diamond Jewellery in Vadodara`, template: `%s | ${site.name}` },
  description: site.description,
  keywords: site.keywords,
  applicationName: site.name,
  authors: [{ name: site.legalName }],
  alternates: { canonical: '/' },
  icons: { icon: '/favicon.png', apple: '/images/brand/icon.png' },
  openGraph: {
    type: 'website',
    siteName: site.name,
    locale: site.locale,
    url: siteUrl(),
    title: site.name,
    description: site.description,
    images: [{ url: '/images/og-default.jpg', width: 1200, height: 630, alt: site.name }],
  },
  twitter: { card: 'summary_large_image', title: site.name, description: site.description, images: ['/images/og-default.jpg'] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
};

export const viewport: Viewport = {
  themeColor: '#662d91',
  width: 'device-width',
  initialScale: 1,
};

const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [categories, collections, branches, rates, content, blog, gallery] = await Promise.all([
    getCategories(),
    getCollections(),
    getBranches(),
    getMetalRates(),
    getWebsiteContent(),
    getBlogPosts(1),
    getGallery(),
  ]);

  const nav: NavData = {
    categories: buildCategoryTree(categories),
    hasBlog: blog.items.length > 0,
    hasGallery: gallery.length > 0,
    collections: collections.map((c) => ({ name: c.name, slug: c.slug })),
    branches: branches.map((b) => ({ name: b.name, slug: b.slug })),
    goldRate22k: rates.find((r) => r.metal === 'Gold' && r.purity.startsWith('22'))?.ratePerGram,
  };

  const settings = { tagline: content.tagline, contact: content.contact, social: content.social };

  return (
    <html lang="en-IN" className={`${playfair.variable} ${poppins.variable}`}>
      <body className="flex min-h-screen flex-col">
        <JsonLd data={[organizationJsonLd(settings), websiteJsonLd()]} />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2">
          Skip to content
        </a>
        <Providers settings={settings}>
          <TopBar messages={content.announcements} goldRate22k={nav.goldRate22k} />
          <Header nav={nav} />
          <main id="main" className="flex-1">
            {children}
          </main>
          <Footer nav={nav} branches={branches} settings={settings} />
          <FloatingActions />
        </Providers>
        {GA_ID && (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
            <Script id="ga4" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
