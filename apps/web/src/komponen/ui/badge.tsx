import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Status tags as in Office: a coloured word on a quiet tint of itself, every
// pair AA as text. The badge always carries a word; colour is never the only
// signal.
const badgeVariants = cva(
  'inline-flex w-fit shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[13px] leading-[1.4] font-semibold whitespace-nowrap [&>svg]:pointer-events-none',
  {
    variants: {
      variant: {
        sukses: 'bg-teal-light text-moss-dark',
        tunggu: 'bg-surface-yellow text-yellow-dark',
        tolak: 'bg-coral-light text-coral-dark',
        info: 'bg-surface-pricing text-blue-pressed',
        netral: 'bg-surface text-slate',
      },
    },
    defaultVariants: { variant: 'netral' },
  },
);

function Badge({ className, variant, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" data-variant={variant} className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
