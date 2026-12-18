'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { ImageRef } from '@/types';
import { SafeImage } from '@/components/common/SafeImage';
import { cn } from '@/lib/utils/cn';

const SIZES = '(min-width:1024px) 25vw, (min-width:640px) 33vw, 50vw';

/** Product photo with a second one on hover. A second photo that cannot be loaded is left out. */
export function ProductCardImages({ first, second, priority }: { first?: ImageRef; second?: ImageRef; priority?: boolean }) {
  const [secondReady, setSecondReady] = useState(false);
  return (
    <>
      <span className={cn('absolute inset-0 transition-opacity duration-500', secondReady && 'group-hover:opacity-0')}>
        <SafeImage src={first?.url} alt={first?.alt ?? ''} fill priority={priority} sizes={SIZES} className="object-cover" />
      </span>
      {second && (
        <Image
          src={second.url}
          alt=""
          fill
          sizes={SIZES}
          onLoad={() => setSecondReady(true)}
          className={cn('object-cover opacity-0 transition-opacity duration-500', secondReady && 'group-hover:opacity-100')}
        />
      )}
    </>
  );
}
