import type { ReactNode } from 'react';
import { Switch as SwitchPrimitive, type SwitchProps } from 'react-aria-components';
import { cn } from '@/lib/utils';

// On/off for a rule that applies once saved (Pengaturan). RAC renders the
// <label>; children are its text. On is the primary black, off the stone
// track; both are 3:1 against white.
function Switch({
  className,
  children,
  ...props
}: Omit<SwitchProps, 'className' | 'children'> & { className?: string; children?: ReactNode }) {
  return (
    <SwitchPrimitive
      data-slot="switch"
      className={cn('group flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink data-disabled:cursor-not-allowed', className)}
      {...props}
    >
      <span
        aria-hidden
        className="inline-flex h-6 w-11 shrink-0 items-center rounded-full bg-stone p-0.5 transition-colors duration-(--gerak-cepat) group-data-disabled:opacity-60 group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-ring group-data-selected:bg-primary"
      >
        <span className="block size-5 rounded-full bg-canvas shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-(--gerak-cepat) group-data-selected:translate-x-5" />
      </span>
      {children}
    </SwitchPrimitive>
  );
}

export { Switch };
