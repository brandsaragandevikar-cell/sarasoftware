'use client';

import type { ComponentProps } from 'react';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils/cn';

export const Tabs = TabsPrimitive.Root;
export const TabsList = TabsPrimitive.List;
export const TabsContent = TabsPrimitive.Content;

/** One entry of a list at the side; the open one has a purple edge. */
export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'flex min-h-11 items-center justify-between gap-2 border-l-4 px-4 py-2 text-left text-sm data-[state=active]:border-primary data-[state=active]:bg-surface data-[state=active]:font-medium data-[state=active]:text-primary data-[state=inactive]:border-transparent data-[state=inactive]:bg-muted data-[state=inactive]:hover:bg-tint',
        className,
      )}
      {...props}
    />
  );
}
