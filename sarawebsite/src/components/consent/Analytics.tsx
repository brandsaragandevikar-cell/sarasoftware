'use client';

import Script from 'next/script';
import { useConsent } from '@/lib/consent';

/** Google Analytics, loaded only after the visitor allows performance cookies. */
export function Analytics({ id }: { id: string }) {
  if (!useConsent()?.performance) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id}`} strategy="afterInteractive" />
      <Script id="ga4" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}');`}
      </Script>
    </>
  );
}
