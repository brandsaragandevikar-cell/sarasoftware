'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Heart, MessageCircle, Trash2 } from 'lucide-react';
import { useSiteSettings } from '@/components/common/SiteSettings';
import { useWishlist } from '@/lib/wishlist';
import { whatsappLink } from '@/lib/utils/format';
import { ButtonLink, EmptyState, buttonClasses } from '@/components/ui';
import { ImagePlaceholder } from '@/components/cards';

export function WishlistView() {
  const { items, remove } = useWishlist();
  const { contact } = useSiteSettings();
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Heart className="h-10 w-10" aria-hidden />}
        title="Your wishlist is empty"
        description="Tap the heart on any design to save it here."
        action={<ButtonLink href="/search">Browse Jewellery</ButtonLink>}
      />
    );
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const share = `Hello, I am interested in these designs:\n${items
    .map((i, n) => `${n + 1}. ${i.name}${i.sku ? ` (SKU: ${i.sku})` : ''} ${origin}/product/${i.slug}`)
    .join('\n')}`;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{items.length} saved design{items.length === 1 ? '' : 's'}</p>
        <a href={whatsappLink(contact.whatsapp, share)} target="_blank" rel="noopener noreferrer" className={buttonClasses('whatsapp')}>
          <MessageCircle className="h-4 w-4" aria-hidden /> Share list on WhatsApp
        </a>
      </div>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <li key={item.slug} className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
            <Link href={`/product/${item.slug}`} className="relative block aspect-square bg-muted">
              {item.image ? <Image src={item.image} alt={item.name} fill sizes="(min-width:1024px) 25vw, 50vw" className="object-cover" /> : <ImagePlaceholder />}
            </Link>
            <div className="flex items-start justify-between gap-2 p-3">
              <div>
                <Link href={`/product/${item.slug}`} className="text-sm font-medium hover:text-primary">
                  {item.name}
                </Link>
                {item.meta && <p className="text-xs text-ink-muted">{item.meta}</p>}
              </div>
              <button type="button" onClick={() => remove(item.slug)} aria-label={`Remove ${item.name}`} className="rounded-full p-1.5 text-ink-muted hover:text-error">
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
