import path from 'node:path';
import type { NextConfig } from 'next';
import { oldNameRewrites } from './src/config/old-website';
import { mergedCategoryRedirects } from './src/lib/catalog/merged-categories';
import { movedCollectionRedirects } from './src/lib/catalog/moved-collections';
import { COOKIE_INFO } from './src/lib/consent-cookie';

/**
 * Images: product/category photos come from the backend (relative /uploads paths are made
 * absolute with the API origin). Allow that host plus any extra hosts in IMAGE_HOSTS
 * (comma separated, e.g. a CDN or Supabase Storage domain).
 */
const apiUrl = process.env.API_BASE_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
const apiHost = (() => {
  try {
    return new URL(apiUrl);
  } catch {
    return new URL('http://localhost:3000');
  }
})();
const DEFAULT_IMAGE_HOSTS = ['images.unsplash.com'];
const extraHosts = Array.from(
  new Set([
    ...DEFAULT_IMAGE_HOSTS,
    ...(process.env.IMAGE_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean),
  ]),
);

const remotePatterns = [
  { protocol: apiHost.protocol.replace(':', '') as 'http' | 'https', hostname: apiHost.hostname, port: apiHost.port, pathname: '/**' },
  ...extraHosts.map((hostname) => ({ protocol: 'https' as const, hostname, pathname: '/**' })),
];

// "next dev" runs its scripts with eval; the live website never allows it
const devScripts = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '';

const csp = [
  "default-src 'self'",
  // Next.js inline bootstrap scripts + Turnstile + Google Analytics + Razorpay Checkout (Gold SIP payments)
  `script-src 'self' 'unsafe-inline'${devScripts} https://challenges.cloudflare.com https://www.googletagmanager.com https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${apiHost.origin} ${extraHosts.map((h) => `https://${h}`).join(' ')} https://www.google-analytics.com https://www.googletagmanager.com https://cdn.razorpay.com`,
  "font-src 'self'",
  `connect-src 'self' ${apiHost.origin} https://challenges.cloudflare.com https://www.google-analytics.com https://region1.google-analytics.com https://api.razorpay.com https://lumberjack.razorpay.com`,
  'frame-src https://challenges.cloudflare.com https://www.google.com https://maps.google.com https://api.razorpay.com https://checkout.razorpay.com',
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    remotePatterns,
    // No AVIF: making it for one home page takes over 500 MB, and the server is stopped at 512 MB. WebP stays below 430 MB
    formats: ['image/webp'],
  },
  webpack(config, { dir, isServer }) {
    // The React copy inside Next 15.5 sometimes draws the whole page again (error 418) and sometimes loses a click on a
    // link; see the files for the reasons
    if (!isServer) {
      config.module.rules.push({
        test: /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.(production|development)\.js$/,
        enforce: 'pre',
        use: [path.join(dir, 'patches/react-hydration-fix.cjs'), path.join(dir, 'patches/react-lost-click-fix.cjs')],
      });
    }
    return config;
  },
  async redirects() {
    return [
      ...mergedCategoryRedirects(),
      ...movedCollectionRedirects(),
      // The cookie page is a section of the privacy policy since 30 December 2026
      { source: '/cookies', destination: COOKIE_INFO, permanent: true },
      // RSS feed of the old website
      { source: '/index.php', has: [{ type: 'query', key: 'route', value: 'journal3/blog/feed' }], destination: '/blog/feed.xml', permanent: true },
    ];
  },
  // Old short names (/bangle, /about_us). Pages of this website come first
  async rewrites() {
    return oldNameRewrites();
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
