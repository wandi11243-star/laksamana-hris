import type { ComponentProps } from 'react';
import { Input as InputPrimitive } from 'react-aria-components';
import { cn } from '@/lib/utils';

// DESIGN.md text-input: white fill, 8px radius, 16px text (no iOS zoom).
// The edge is `input` (stone, 3:1 on white); focus swaps it for the ring.
const kelasIsian =
  'w-full min-w-0 rounded-lg border border-input bg-canvas px-4 py-3 text-base text-ink placeholder:text-steel focus-visible:border-ring focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-surface disabled:text-steel aria-invalid:border-destructive';

function Input({ className, ...props }: Omit<ComponentProps<typeof InputPrimitive>, 'className'> & { className?: string }) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        kelasIsian,
        'min-h-11 file:mr-3 file:rounded-full file:border-0 file:bg-surface file:px-3 file:py-1 file:text-sm file:font-medium file:text-ink',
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
