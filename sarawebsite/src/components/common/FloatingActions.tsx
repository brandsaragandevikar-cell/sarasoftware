'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { site } from '@/config/site';
import { whatsappLink } from '@/lib/utils/format';
import { cn } from '@/lib/utils/cn';
import { trackEvent } from '@/lib/analytics';
import { useConsent } from '@/lib/consent';
import { useProductContext } from './ProductContext';
import { useSiteSettings } from './SiteSettings';

const WhatsAppIcon = () => (
  <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current" aria-hidden>
    <path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4c-1-1.6-1.5-3.3-1.5-5.2C2.2 6.6 6.6 2.2 12 2.2c2.6 0 5.1 1 6.9 2.9 1.8 1.8 2.9 4.3 2.9 6.9 0 5.4-4.4 9.8-9.8 9.8zm8.3-18.1C18.1 1.5 15.1.3 12 .3 5.5.3.3 5.5.3 12c0 2.1.5 4.1 1.6 5.9L.2 23.7l6-1.6c1.7.9 3.7 1.4 5.7 1.4 6.5 0 11.7-5.2 11.7-11.7 0-3.1-1.2-6.1-3.3-8.1z" />
  </svg>
);

/** Fixed bottom-right: scroll-to-top (after 400px) above the WhatsApp inquiry button. */
export function FloatingActions() {
  const [showTop, setShowTop] = useState(false);
  const pathname = usePathname();
  const product = useProductContext();
  const { contact } = useSiteSettings();

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 400);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const message = product
    ? `Hello, I would like to inquire about this jewellery:\n${product.name}${product.sku ? ` (SKU: ${product.sku})` : ''}\n${typeof window !== 'undefined' ? window.location.origin : ''}${pathname}`
    : site.whatsappDefaultMessage;

  // On phones the cookie notice uses the same corner, so these buttons wait until it is answered
  const noticeOpen = useConsent() === null;

  return (
    <div className={cn('fixed bottom-4 right-4 z-40 flex flex-col items-center gap-3 sm:bottom-6 sm:right-6', noticeOpen && 'max-sm:hidden')}>
      <button
        type="button"
        aria-label="Scroll to top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        className={cn(
          'flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-primary shadow-card transition-opacity duration-300 hover:bg-tint',
          showTop ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        tabIndex={showTop ? 0 : -1}
      >
        <ArrowUp className="h-5 w-5" aria-hidden />
      </button>
      <a
        href={whatsappLink(contact.whatsapp, message)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with us on WhatsApp"
        title="Chat with us"
        onClick={() => trackEvent('whatsapp_click', { page: pathname, product: product?.sku })}
        className="pulse-ring flex h-14 w-14 items-center justify-center rounded-full bg-whatsapp text-on-primary shadow-hover transition-transform hover:scale-105"
      >
        <WhatsAppIcon />
      </a>
    </div>
  );
}
