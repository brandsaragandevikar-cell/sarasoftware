'use client';

import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from 'react';
import { site } from '@/config/site';
import { whatsappLink } from '@/lib/utils/format';

/**
 * Contact details and social links from CMS > Website > Settings, available to client
 * components. Falls back to config/site.ts when no provider is mounted.
 */
export type ClientSiteSettings = {
  tagline: string;
  contact: { whatsapp: string; phoneDisplay: string; phoneTel: string; email: string };
  social: Record<'instagram' | 'facebook' | 'youtube', string>;
};

const fallback: ClientSiteSettings = { tagline: site.tagline, contact: site.contact, social: site.social };
const SiteSettingsContext = createContext<ClientSiteSettings>(fallback);

export function SiteSettingsProvider({ value, children }: { value?: ClientSiteSettings; children: ReactNode }) {
  return <SiteSettingsContext.Provider value={value ?? fallback}>{children}</SiteSettingsContext.Provider>;
}

export function useSiteSettings(): ClientSiteSettings {
  return useContext(SiteSettingsContext);
}

/** A WhatsApp link to the number set in the CMS (or `number`, e.g. a branch's own). Usable from server components. */
export function WhatsAppAnchor({
  message,
  number,
  children,
  ...rest
}: { message: string; number?: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const { contact } = useSiteSettings();
  return (
    <a href={whatsappLink(number || contact.whatsapp, message)} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  );
}
