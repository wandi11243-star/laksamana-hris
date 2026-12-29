import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

// Office table: white card, muted capital head, hairline row rules, quiet
// hover. The frame scrolls sideways on narrow screens
// so a wide table never pushes the page past the viewport.
function Table({ className, bingkai, ...props }: ComponentProps<'table'> & { bingkai?: string }) {
  return (
    <div data-slot="table-container" className={cn('overflow-x-auto rounded-panel border border-hairline-soft bg-canvas shadow-panel', bingkai)}>
      <table data-slot="table" className={cn('w-full border-collapse text-sm text-ink', className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: ComponentProps<'thead'>) {
  return <thead data-slot="table-header" className={cn('bg-surface text-left', className)} {...props} />;
}

function TableBody({ className, ...props }: ComponentProps<'tbody'>) {
  return <tbody data-slot="table-body" className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

function TableRow({ className, ...props }: ComponentProps<'tr'>) {
  return <tr data-slot="table-row" className={cn('border-b border-hairline-soft [&:has(td)]:hover:bg-surface/70', className)} {...props} />;
}

function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      data-slot="table-head"
      scope="col"
      className={cn('px-3 py-3 text-left align-bottom text-xs font-semibold tracking-wide whitespace-nowrap text-steel uppercase', className)}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: ComponentProps<'td'>) {
  return <td data-slot="table-cell" className={cn('px-3 py-2 align-top', className)} {...props} />;
}

function TableCaption({ className, ...props }: ComponentProps<'caption'>) {
  return <caption data-slot="table-caption" className={cn('mt-3 text-sm text-steel', className)} {...props} />;
}

// Wide tables: the name column and the head row stay put while scrolling. The
// frozen cell inherits its row's background, so that background must be opaque.
const kelasKolomBeku = 'sticky left-0 z-10 bg-inherit shadow-[1px_0_0_var(--color-hairline)]';
const kelasKepalaBeku = 'sticky top-0 z-20 bg-surface shadow-[0_1px_0_var(--color-hairline)]';

export { kelasKepalaBeku, kelasKolomBeku, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow };
