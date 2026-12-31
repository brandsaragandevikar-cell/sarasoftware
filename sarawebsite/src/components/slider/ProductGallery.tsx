'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';
import type { ImageRef } from '@/types';
import { cn } from '@/lib/utils/cn';
import { LogoFallback, SafeImage } from '@/components/common/SafeImage';

/** Product images with thumbnails, zoom-on-hover and a full-screen lightbox. */
export function ProductGallery({ images, name }: { images: ImageRef[]; name: string }) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [lightbox, setLightbox] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);

  const go = useCallback((dir: 1 | -1) => setActive((i) => (i + dir + images.length) % images.length), [images.length]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(false);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const opener = openRef.current;
    return () => {
      opener?.focus({ preventScroll: true });
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [lightbox, go]);

  if (images.length === 0) {
    return (
      <div className="relative aspect-square w-full max-w-[calc(100dvh-9rem)] overflow-hidden rounded-lg border border-line">
        <LogoFallback />
      </div>
    );
  }

  const current = images[active];

  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-start">
      {images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto sm:max-h-[calc(100dvh-9rem)] sm:w-20 sm:shrink-0 sm:flex-col sm:overflow-y-auto" aria-label="Product images">
          {images.map((img, i) => (
            <li key={`${img.url}-${i}`} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === active}
                className={cn('relative block h-16 w-16 overflow-hidden rounded-md border-2 sm:h-20 sm:w-20', i === active ? 'border-primary' : 'border-line')}
              >
                <SafeImage src={img.url} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* A square that always fits the screen. The full-screen button belongs to it, so it stays in its corner. */}
      <div className="relative w-full min-w-0 flex-1 lg:max-w-[calc(100dvh-9rem)]">
        <div
          className="relative aspect-square cursor-zoom-in overflow-hidden rounded-lg border border-line bg-muted"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
          }}
          onMouseLeave={() => setZoom(null)}
          onClick={() => setLightbox(true)}
        >
          <SafeImage
            src={current.url}
            alt={current.alt || name}
            fill
            priority
            sizes="(min-width:1024px) 50vw, 100vw"
            className="object-cover transition-transform duration-200"
            style={zoom ? { transform: 'scale(1.9)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
        </div>
        <button
          ref={openRef}
          type="button"
          onClick={() => setLightbox(true)}
          aria-label="View full screen"
          className="absolute bottom-3 right-3 rounded-full bg-surface/90 p-2 text-primary shadow-card"
        >
          <Expand className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {/* On the page itself, not in here: the photos stay in view while scrolling (sticky), which keeps everything
          inside them below the menu bar and the products further down, whatever its z-index */}
      {lightbox &&
        createPortal(
          <div role="dialog" aria-modal="true" aria-label={`${name} images`} className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/90 p-4">
            <button ref={closeRef} type="button" onClick={() => setLightbox(false)} aria-label="Close" className="absolute right-4 top-4 z-10 rounded-full bg-surface p-2 text-ink">
              <X className="h-5 w-5" aria-hidden />
            </button>
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => go(-1)} aria-label="Previous image" className="absolute left-4 z-10 rounded-full bg-surface p-2 text-ink">
                  <ChevronLeft className="h-5 w-5" aria-hidden />
                </button>
                <button type="button" onClick={() => go(1)} aria-label="Next image" className="absolute right-4 z-10 rounded-full bg-surface p-2 text-ink">
                  <ChevronRight className="h-5 w-5" aria-hidden />
                </button>
              </>
            )}
            <div className="relative h-[80vh] w-full max-w-4xl">
              <SafeImage src={current.url} alt={current.alt || name} fill sizes="100vw" className="object-contain" />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
