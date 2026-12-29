import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Names of our own theme (app/globals.css) that tailwind-merge cannot tell apart by itself. */
const merge = extendTailwindMerge({ extend: { theme: { shadow: ['card', 'hover', 'header'], font: ['heading', 'body'] } } });

/** Joins class names, skipping empty values. Of two classes for the same thing, the last one wins. */
export function cn(...classes: ClassValue[]): string {
  return merge(clsx(classes));
}
