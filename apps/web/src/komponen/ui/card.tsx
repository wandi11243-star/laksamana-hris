import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Sisip } from '@/lib/sisip';
import { cn } from '@/lib/utils';

// DESIGN.md cards: the plain 16px working card, the 28px feature card and
// the pastel sticky-note tints. A tint is for one highlighted block per
// screen, not for every card. Cards pad themselves; the parts below only
// space their content. For a <p>, <section> or <li> use asChild; for a
// long block cardVariants() as the className reads better.
const cardVariants = cva('text-card-foreground', {
  variants: {
    variant: {
      default: 'rounded-2xl border border-hairline-soft bg-card p-6',
      fitur: 'rounded-[28px] border border-hairline-soft bg-card p-8',
      kuning: 'rounded-[28px] bg-brand-yellow p-8 text-primary',
      coral: 'rounded-[28px] bg-coral-light p-8 text-primary',
      teal: 'rounded-[28px] bg-teal-light p-8 text-primary',
      rose: 'rounded-[28px] bg-rose-light p-8 text-primary',
    },
  },
  defaultVariants: { variant: 'default' },
});

function Card({
  className,
  variant,
  asChild = false,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof cardVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Sisip : 'div';
  return <Comp data-slot="card" className={cn(cardVariants({ variant }), className)} {...props} />;
}

function CardHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-header" className={cn('flex flex-col gap-1', className)} {...props} />;
}

function CardTitle({ className, ...props }: ComponentProps<'h2'>) {
  return (
    <h2 data-slot="card-title" className={cn('text-lg font-medium tracking-tight text-ink', className)} {...props} />
  );
}

function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="card-description" className={cn('text-sm text-steel', className)} {...props} />;
}

function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('mt-3', className)} {...props} />;
}

function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="card-footer" className={cn('mt-4 flex flex-wrap items-center gap-2', className)} {...props} />;
}

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle, cardVariants };
