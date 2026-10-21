import type { ComponentProps } from 'react';
import { TextArea as TextAreaPrimitive } from 'react-aria-components';
import { cn } from '@/lib/utils';
import { kelasIsian } from './input';

function Textarea({ className, ...props }: Omit<ComponentProps<typeof TextAreaPrimitive>, 'className'> & { className?: string }) {
  return <TextAreaPrimitive data-slot="textarea" className={cn(kelasIsian, 'min-h-24', className)} {...props} />;
}

export { Textarea };
