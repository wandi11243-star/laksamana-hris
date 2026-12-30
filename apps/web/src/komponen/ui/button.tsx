import type { ReactNode, RefAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { CircleNotch } from '@phosphor-icons/react';
import { Button as ButtonPrimitive, type ButtonProps as ButtonPrimitiveProps } from 'react-aria-components';
import { Sisip } from '@/lib/sisip';
import { cn } from '@/lib/utils';

// Office buttons on the shadcn React Aria base: 10px corners, capitalised
// words, one gold action; `outline` and `bahaya` stay quiet. Heights follow
// the fields: 44px tap targets on phones, compact on desktop. `tombol` marks anything styled as a button (route
// links too) for the press feedback in gaya/gerak.css.
// `kuning` and `biru` are older call-site names for the same gold action.
const kelasUtama =
  'bg-primary text-primary-foreground shadow-md shadow-gold/25 hover:bg-gold-hover data-disabled:bg-hairline data-disabled:text-steel';

const buttonVariants = cva(
  'tombol inline-flex shrink-0 items-center justify-center gap-2 rounded-field text-sm leading-[1.3] font-semibold whitespace-nowrap capitalize select-none data-disabled:pointer-events-none data-disabled:shadow-none aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: kelasUtama,
        kuning: kelasUtama,
        biru: kelasUtama,
        putih: 'bg-canvas text-gold-deep shadow-panel hover:bg-surface data-disabled:bg-hairline data-disabled:text-steel',
        outline:
          'border border-hairline-strong bg-canvas text-ink hover:border-gold hover:bg-surface data-disabled:border-transparent data-disabled:bg-hairline data-disabled:text-steel',
        // For actions on a card, where a white `outline` button blends into the card.
        lembut:
          'border border-gold bg-gold-soft text-gold-deep hover:border-gold-deep hover:bg-gold-soft/60 data-disabled:border-transparent data-disabled:bg-hairline data-disabled:text-steel',
        bahaya:
          'border border-hairline-strong bg-canvas text-destructive hover:bg-coral-light/40 data-disabled:border-transparent data-disabled:bg-hairline data-disabled:text-steel',
        ghost: 'bg-transparent text-ink hover:bg-shell data-disabled:text-steel',
        link: 'min-h-0 rounded-sm p-0 text-left whitespace-normal text-gold-deep normal-case hover:underline data-disabled:text-steel',
      },
      size: {
        default: 'tinggi-isian px-4 py-2 lg:py-1.5',
        sm: 'tinggi-segmen px-3.5 py-2 lg:py-1',
        icon: 'ukur-ikon p-0',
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
    /**
     * The action is still running: show "Memproses…" and block presses. Keep
     * it true until the server has answered and the data on screen is current.
     */
    memproses?: boolean;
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
  memproses = false,
  children,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Sisip data-slot="button" className={cn(buttonVariants({ variant, size }), className)}>
        {children}
      </Sisip>
    );
  }
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size }), className)}
      onPress={onPress ?? (onClick ? () => onClick() : undefined)}
      isDisabled={memproses || (isDisabled ?? disabled)}
      aria-busy={memproses || undefined}
      {...props}
    >
      {memproses ? (
        <>
          <CircleNotch size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />
          Memproses…
        </>
      ) : (
        children
      )}
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
