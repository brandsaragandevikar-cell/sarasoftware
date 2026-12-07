'use client';

import { Heart } from 'lucide-react';
import { useWishlist, type WishlistItem } from '@/lib/wishlist';
import { cn } from '@/lib/utils/cn';
import { trackEvent } from '@/lib/analytics';

export function WishlistButton({ item, className, withLabel }: { item: WishlistItem; className?: string; withLabel?: boolean }) {
  const { has, toggle } = useWishlist();
  const active = has(item.slug);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${item.name} from wishlist` : `Add ${item.name} to wishlist`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(item);
        if (!active) trackEvent('add_to_wishlist', { item_id: item.sku ?? item.slug });
      }}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full bg-surface/90 text-primary transition-colors hover:bg-surface',
        withLabel ? 'h-11 border border-primary px-5 text-sm font-medium' : 'h-9 w-9 shadow-card',
        className,
      )}
    >
      <Heart className={cn('h-4 w-4', active && 'fill-current')} aria-hidden />
      {withLabel && (active ? 'Saved to Wishlist' : 'Add to Wishlist')}
    </button>
  );
}
