'use client';

import type { ComponentProps } from 'react';
import { Slider as SliderPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils/cn';

/** A line with one handle for each value. `handles` names them for screen readers, `say` turns a value into words. */
export function Slider({
  className,
  value,
  handles,
  say,
  ...props
}: Omit<ComponentProps<typeof SliderPrimitive.Root>, 'value' | 'defaultValue'> & { value: number[]; handles: string[]; say: (value: number) => string }) {
  return (
    <SliderPrimitive.Root data-slot="slider" value={value} className={cn('relative flex h-6 w-full touch-none select-none items-center', className)} {...props}>
      <SliderPrimitive.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-line">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {value.map((v, i) => (
        <SliderPrimitive.Thumb
          key={handles[i]}
          aria-label={handles[i]}
          aria-valuetext={say(v)}
          // The area around the handle belongs to it as well, so a finger does not miss it
          className="relative block h-5 w-5 cursor-grab rounded-full border-2 border-primary bg-surface shadow-card before:absolute before:-inset-3 active:cursor-grabbing"
        />
      ))}
    </SliderPrimitive.Root>
  );
}
