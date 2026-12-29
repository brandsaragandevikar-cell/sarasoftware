'use client';

import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui';
import { useConsent } from '@/lib/consent';

/**
 * Google Map. Google may set its own cookies, so the map loads only when functional cookies are allowed
 * or the visitor asks for this one map.
 */
export function MapEmbed({ title, src, className }: { title: string; src: string; className: string }) {
  const [shown, setShown] = useState(false);
  const allowed = useConsent()?.functional === true;
  if (shown || allowed) {
    return <iframe title={title} src={src} className={className} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />;
  }
  return (
    <div className={`${className} flex flex-col items-center justify-center gap-3 bg-muted px-6 text-center`}>
      <MapPin className="h-8 w-8 text-primary" aria-hidden />
      <p className="max-w-sm text-sm text-ink-soft">This map comes from Google, which may set its own cookies.</p>
      <Button onClick={() => setShown(true)} variant="outline" size="sm">
        Show map
      </Button>
    </div>
  );
}
