import type { ReactNode } from 'react';
import { Check } from '@phosphor-icons/react';
import { Checkbox as CheckboxPrimitive, type CheckboxProps } from 'react-aria-components';
import { cn } from '@/lib/utils';

// RAC renders the <label> itself: the children are the label text and the
// whole row is the 44px target. Checked is the primary black, not brand
// yellow: yellow on white is 1.47:1, under the 3:1 edge contrast.
function Checkbox({
  className,
  children,
  ...props
}: Omit<CheckboxProps, 'className' | 'children'> & { className?: string; children?: ReactNode }) {
  return (
    <CheckboxPrimitive
      data-slot="checkbox"
      className={cn('group flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink data-disabled:cursor-not-allowed', className)}
      {...props}
    >
      {({ isSelected }) => (
        <>
          <span
            data-slot="checkbox-kotak"
            aria-hidden
            className="grid size-5 shrink-0 place-items-center rounded-[6px] border border-input bg-canvas text-primary-foreground group-data-disabled:bg-surface group-data-focus-visible:outline-2 group-data-focus-visible:outline-offset-2 group-data-focus-visible:outline-ring group-data-selected:border-primary group-data-selected:bg-primary"
          >
            {isSelected && <Check size={14} weight="bold" />}
          </span>
          {children}
        </>
      )}
    </CheckboxPrimitive>
  );
}

export { Checkbox };
