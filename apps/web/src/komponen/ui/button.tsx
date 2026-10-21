import type { ReactNode, RefAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Button as ButtonPrimitive, type ButtonProps as ButtonPrimitiveProps } from 'react-aria-components';
import { Sisip } from '@/lib/sisip';
import { cn } from '@/lib/utils';

// DESIGN.md buttons on the shadcn React Aria base: pill CTAs (owner
// override of R-11, see token.css), a rectangular ghost and an inline
// link. Every size keeps the 44px tap target. `tombol` marks anything
// styled as a button (route links too) for the press feedback in
// gaya/gerak.css.
const buttonVariants = cva(
  'tombol inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm leading-[1.3] font-medium whitespace-nowrap select-none data-disabled:pointer-events-none aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-charcoal data-disabled:bg-hairline data-disabled:text-steel',
        kuning: 'bg-brand-yellow text-primary hover:bg-yellow-deep data-disabled:bg-hairline data-disabled:text-steel',
        biru: 'bg-brand-blue text-on-primary hover:bg-blue-pressed data-disabled:bg-hairline data-disabled:text-steel',
        putih: 'bg-on-dark text-primary hover:bg-surface data-disabled:bg-hairline data-disabled:text-steel',
        outline:
          'border border-input bg-transparent text-ink hover:bg-accent data-disabled:border-transparent data-disabled:bg-hairline data-disabled:text-steel',
        bahaya:
          'border border-input bg-transparent text-destructive hover:bg-coral-light/40 data-disabled:border-transparent data-disabled:bg-hairline data-disabled:text-steel',
        ghost: 'rounded-lg bg-transparent text-ink hover:bg-accent data-disabled:text-steel',
        link: 'min-h-0 rounded-sm p-0 text-left whitespace-normal text-brand-blue hover:underline data-disabled:text-steel',
      },
      size: {
        default: 'min-h-11 px-6 py-3',
        sm: 'min-h-11 px-4 py-2',
        icon: 'size-11 p-0',
      },
    },
    compoundVariants: [
      { variant: 'ghost', size: 'default', className: 'px-3 py-2' },
      { variant: 'link', className: 'min-h-0 p-0' },
    ],
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

type ButtonProps = Omit<ButtonPrimitiveProps, 'className' | 'onClick' | 'children'> &
  RefAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    /** Alias of onPress, so call sites read like a DOM button. */
    onClick?: () => void;
    /** Alias of isDisabled. */
    disabled?: boolean;
    /** Style the single child (a router link) as this button instead. */
    asChild?: boolean;
    children?: ReactNode;
  };

function Button({
  className,
  variant = 'default',
  size = 'default',
  onClick,
  onPress,
  disabled,
  isDisabled,
  asChild = false,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Sisip data-slot="button" className={cn(buttonVariants({ variant, size }), className)}>
        {props.children as ReactNode}
      </Sisip>
    );
  }
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size }), className)}
      onPress={onPress ?? (onClick ? () => onClick() : undefined)}
      isDisabled={isDisabled ?? disabled}
      {...props}
    />
  );
}

export { Button, buttonVariants };
