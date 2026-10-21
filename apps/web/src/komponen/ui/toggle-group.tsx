import type { ComponentProps } from 'react';
import { ToggleButtonGroup as ToggleGroupPrimitive, ToggleButton as TogglePrimitive } from 'react-aria-components';
import { cn } from '@/lib/utils';
import { kelasPil } from './tabs';

// Segmented choice in the tab-pill look (Absen arah, jenis pengajuan).
// Single selection renders a radiogroup; pass disallowEmptySelection for a
// required choice so a second tap never clears it.
function ToggleGroup({ className, ...props }: Omit<ComponentProps<typeof ToggleGroupPrimitive>, 'className'> & { className?: string }) {
  return <ToggleGroupPrimitive data-slot="toggle-group" className={cn('flex gap-2', className)} {...props} />;
}

function ToggleGroupItem({ className, ...props }: Omit<ComponentProps<typeof TogglePrimitive>, 'className'> & { className?: string }) {
  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      className={cn(
        kelasPil,
        'data-selected:border-primary data-selected:bg-primary data-selected:text-primary-foreground data-selected:hover:text-primary-foreground',
        className,
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
