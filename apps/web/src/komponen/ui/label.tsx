import { cva, type VariantProps } from 'class-variance-authority';
import { LabelContext, Label as LabelPrimitive, type LabelProps } from 'react-aria-components';
import { cn } from '@/lib/utils';

// Screens wrap a native control in its label (implicit association), so
// the label stacks over the field. `baris` lays a control and its text in
// one row for the few rows that are not a Checkbox/Switch (those render
// their own label). Inside a RAC field (Select) the label is wired by
// context; with htmlFor it opts out of that context.
const labelVariants = cva('text-sm text-ink', {
  variants: {
    tata: {
      tumpuk: 'flex flex-col gap-1 font-semibold',
      baris: 'flex min-h-11 cursor-pointer items-center gap-3',
    },
  },
  defaultVariants: { tata: 'tumpuk' },
});

function Label({ className, tata, htmlFor, slot, ...props }: LabelProps & VariantProps<typeof labelVariants>) {
  const label = (
    <LabelPrimitive data-slot="label" className={cn(labelVariants({ tata }), className)} htmlFor={htmlFor} slot={slot} {...props} />
  );
  if (htmlFor && slot === undefined) {
    return <LabelContext.Provider value={null}>{label}</LabelContext.Provider>;
  }
  return label;
}

export { Label };
