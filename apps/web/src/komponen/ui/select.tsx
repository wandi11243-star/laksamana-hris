import type { ComponentProps, ReactNode } from 'react';
import { CaretDown, Check } from '@phosphor-icons/react';
import {
  Button as ButtonPrimitive,
  ListBoxItem as ListBoxItemPrimitive,
  ListBox as ListBoxPrimitive,
  Popover as PopoverPrimitive,
  Select as SelectPrimitive,
  SelectValue as SelectValuePrimitive,
} from 'react-aria-components';
import { cn } from '@/lib/utils';

// Listbox select for compact filter bars on Kelola (desktop first); forms
// keep NativeSelect. Typeahead, keyboard and the label wiring come from
// RAC: a <Label> placed inside <Select> names the trigger.

function Select({ className, ...props }: Omit<ComponentProps<typeof SelectPrimitive>, 'className'> & { className?: string }) {
  return <SelectPrimitive data-slot="select" className={cn('flex min-w-0 flex-col gap-1', className)} {...props} />;
}

function SelectTrigger({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <ButtonPrimitive
      data-slot="select-trigger"
      className={cn(
        'tinggi-isian flex w-full items-center justify-between gap-3 rounded-field border border-input bg-canvas px-3 py-2 text-left text-base font-normal text-ink outline-none transition-colors data-disabled:cursor-not-allowed data-disabled:bg-surface data-disabled:text-steel hover:border-gold data-focus-visible:border-primary data-focus-visible:outline-2 data-focus-visible:-outline-offset-2 data-focus-visible:outline-ring aria-expanded:border-gold aria-expanded:outline-2 aria-expanded:-outline-offset-2 aria-expanded:outline-gold md:text-sm lg:py-1.5',
        className,
      )}
    >
      {children ?? <SelectValuePrimitive className="min-w-0 truncate data-placeholder:text-steel" />}
      <CaretDown size={16} aria-hidden className="shrink-0 text-steel" />
    </ButtonPrimitive>
  );
}

function SelectContent({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <PopoverPrimitive
      data-slot="select-content"
      offset={4}
      className={cn(
        'z-50 w-(--trigger-width) max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-hairline bg-popover text-popover-foreground shadow-xl shadow-ink/10',
        className,
      )}
    >
      <ListBoxPrimitive className="max-h-72 overflow-auto p-1 outline-none">{children}</ListBoxPrimitive>
    </PopoverPrimitive>
  );
}

function SelectItem({ className, children, ...props }: Omit<ComponentProps<typeof ListBoxItemPrimitive>, 'className' | 'children'> & { className?: string; children: string }) {
  return (
    <ListBoxItemPrimitive
      data-slot="select-item"
      textValue={children}
      className={cn(
        'relative flex min-h-11 cursor-default items-center rounded-lg py-2 pr-9 pl-3 text-sm text-ink outline-none select-none data-disabled:text-pudar data-focused:bg-gold-soft/60 data-selected:font-semibold data-selected:text-gold-deep',
        className,
      )}
      {...props}
    >
      {({ isSelected }) => (
        <>
          {children}
          {isSelected && <Check size={16} weight="bold" aria-hidden className="absolute right-3" />}
        </>
      )}
    </ListBoxItemPrimitive>
  );
}

export { Select, SelectContent, SelectItem, SelectTrigger };
