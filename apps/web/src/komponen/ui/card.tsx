import type { ComponentProps } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Sisip } from '@/lib/sisip';
import { cn } from '@/lib/utils';

// Office cards: white, 16px corners, one soft shadow and no visible edge (the
// transparent border lets a screen colour it for a warning). The tints are for
// one highlighted block per screen. Cards pad themselves; the parts below only
// space their content. For a <p>, <section> or <li> use asChild; for a
// long block cardVariants() as the className reads better.
const cardVariants = cva('rounded-panel border border-transparent text-card-foreground', {
  variants: {
    variant: {
      default: 'bg-card p-5 shadow-panel',
      fitur: 'bg-card p-6 shadow-panel lg:p-7',
      kuning: 'bg-gold-soft p-5 text-ink lg:p-6',
      coral: 'bg-coral-light p-5 text-ink lg:p-6',
      teal: 'bg-teal-light p-5 text-ink lg:p-6',
      rose: 'bg-rose-light p-5 text-ink lg:p-6',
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
    <h2 data-slot="card-title" className={cn('text-xl font-bold text-ink', className)} {...props} />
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
