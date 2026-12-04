import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The project's own radius and shadow names, so a caller's class can replace them.
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ['panel', 'field'], shadow: ['panel', 'panel-hover'] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
