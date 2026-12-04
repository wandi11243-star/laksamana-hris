import type { ComponentProps } from 'react';
import { CaretDown } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { kelasIsian } from './input';

// Native <select> for forms: the phone's own picker is the best one there
// is for crew on mobile. Styled like Input, with the caret drawn on top.
function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <div data-slot="native-select-wrapper" className={cn('relative w-full', className)}>
      <select data-slot="native-select" className={cn(kelasIsian, 'tinggi-isian appearance-none pr-10 lg:py-1.5')} {...props} />
      <CaretDown
        size={16}
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-steel"
      />
    </div>
  );
}

export { NativeSelect };
