import type { ComponentProps } from 'react';
import { Input as InputPrimitive } from 'react-aria-components';
import { cn } from '@/lib/utils';
import { IsianWaktu, type JenisWaktu } from './isian-waktu';

// Office fields: white, a hairline edge that glows gold on hover and turns
// into a deep gold ring on focus. 16px text on phones avoids iOS focus zoom.
const kelasIsian =
  'w-full min-w-0 rounded-field border border-input bg-canvas px-3 py-2 text-base font-normal text-ink transition-colors placeholder:text-stone enabled:hover:border-gold focus-visible:border-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-surface disabled:text-steel aria-invalid:border-destructive md:text-sm';

function Input({ className, ukuran = 'form', ...props }: Omit<ComponentProps<typeof InputPrimitive>, 'className'> & { className?: string; ukuran?: 'form' | 'filter' }) {
  const { type } = props;
  // Date, month and time use Office's own pickers.
  if (type === 'date' || type === 'month' || type === 'time') {
    return <IsianWaktu {...props} jenis={type as JenisWaktu} className={className} ringkas={ukuran === 'filter'} />;
  }
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        kelasIsian,
        'tinggi-isian lg:py-1.5 file:mr-3 file:rounded-md file:border-0 file:bg-surface file:px-3 file:py-1 file:text-sm file:font-medium file:text-ink',
        (ukuran === 'filter' || props.type === 'search') && 'md:min-h-9 md:py-1.5',
        className,
      )}
      {...props}
    />
  );
}

export { Input, kelasIsian };
