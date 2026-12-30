'use client';

import type { ComponentProps } from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils/cn';

export function Switch({ className, ...props }: ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn('relative h-7 w-12 shrink-0 rounded-full bg-ink-muted transition-colors data-[state=checked]:bg-primary', className)}
      {...props}
    >
      <SwitchPrimitive.Thumb className="absolute left-1 top-1 block h-5 w-5 rounded-full bg-surface transition-transform data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}
