'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ProductContextProvider } from './ProductContext';
import { SiteSettingsProvider, type ClientSiteSettings } from './SiteSettings';

export function Providers({ children, settings }: { children: ReactNode; settings?: ClientSiteSettings }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <SiteSettingsProvider value={settings}>
        <ProductContextProvider>{children}</ProductContextProvider>
      </SiteSettingsProvider>
    </QueryClientProvider>
  );
}
