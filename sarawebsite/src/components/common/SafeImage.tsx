'use client';

import Image, { type ImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';

/** The SARA logo in place of a missing photo: 80% of the width, own proportions, centred. */
export function LogoFallback({ className }: { className?: string }) {
  return (
    <span className={cn('absolute inset-0 flex items-center justify-center bg-tint', className)} data-fallback="logo">
      <Image src="/images/brand/sara-logo-3.png" alt="" width={279} height={207} unoptimized className="h-auto max-h-[90%] w-4/5 object-contain" />
    </span>
  );
}

/**
 * next/image inside a fixed-size box that shows the logo when the photo is missing or cannot be loaded.
 * The box keeps its size, so nothing on the page moves.
 */
export function SafeImage({ src, alt, onError, ...props }: Omit<ImageProps, 'src'> & { src?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const ref = useRef<HTMLImageElement>(null);

  // A photo can fail before React is running; its error event is then already over
  useEffect(() => {
    const img = ref.current;
    if (src && img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(src);
  }, [src]);

  if (!src || failed === src) {
    return (
      <>
        <LogoFallback />
        {alt && <span className="sr-only">{alt}</span>}
      </>
    );
  }
  return (
    <Image
      ref={ref}
      src={src}
      alt={alt}
      onError={(e) => {
        setFailed(src);
        onError?.(e);
      }}
      {...props}
    />
  );
}
