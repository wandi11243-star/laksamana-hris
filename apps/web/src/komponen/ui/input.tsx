import type { ComponentProps } from 'react';
import { Input as InputPrimitive } from 'react-aria-components';
import { cn } from '@/lib/utils';

// Form fields keep 16px text on phones to avoid iOS focus zoom.
// The edge is `input` (stone, 3:1 on white); focus swaps it for the ring.
const kelasIsian =
  'w-full min-w-0 rounded-xl border border-input bg-canvas px-3 py-2 text-base text-ink transition-colors placeholder:text-steel focus-visible:border-ink focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ink disabled:cursor-not-allowed disabled:bg-surface disabled:text-steel aria-invalid:border-destructive md:text-sm';

function Input({ className, ukuran = 'form', ...props }: Omit<ComponentProps<typeof InputPrimitive>, 'className'> & { className?: string; ukuran?: 'form' | 'filter' }) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        kelasIsian,
        'min-h-11 file:mr-3 file:rounded-full file:border-0 file:bg-surface file:px-3 file:py-1 file:text-sm file:font-medium file:text-ink',
        (ukuran === 'filter' || props.type === 'search') && 'md:min-h-9 md:py-1.5',
        // Native date/time fields carry a picker icon; tighter sides keep the
        // whole date visible in a two-column grid at 390px.
        '[&[type=date]]:px-3 [&[type=month]]:px-3 [&[type=time]]:px-3',
        className,
      )}
      {...props}
    />
  );
}

export { Input, kelasIsian };
