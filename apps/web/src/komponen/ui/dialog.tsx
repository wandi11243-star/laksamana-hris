import type { ComponentProps, ReactNode } from 'react';
import { X } from '@phosphor-icons/react';
import {
  Dialog as DialogPrimitive,
  Heading,
  ModalOverlay as ModalOverlayPrimitive,
  Modal as ModalPrimitive,
  type ModalOverlayProps,
} from 'react-aria-components';
import { cn } from '@/lib/utils';
import { Button } from './button';

// Centered dialog on the shadcn React Aria shape: isOpen/onOpenChange on
// the overlay, focus trap and Escape from RAC. isDismissable lets a tap on
// the dim close it. Name it with <DialogTitle> or aria-label. Motion lives
// in gaya/gerak.css on the data-slot names.
function Dialog({
  className,
  kelasLuar,
  children,
  tombolTutup = true,
  isDismissable = true,
  'aria-label': ariaLabel,
  ...props
}: Omit<ModalOverlayProps, 'className' | 'children'> & {
  className?: string;
  /** Classes for the dimmed overlay (e.g. a darker dim for photos). */
  kelasLuar?: string;
  tombolTutup?: boolean;
  'aria-label'?: string;
  children: ReactNode;
}) {
  return (
    <ModalOverlayPrimitive
      data-slot="dialog-overlay"
      isDismissable={isDismissable}
      className={cn('fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/40 p-4', kelasLuar)}
      {...props}
    >
      <ModalPrimitive className="max-w-full outline-none">
        {/* Width sits on the panel so a caller (the photo viewer) can fit content. */}
        <DialogPrimitive
          data-slot="dialog-content"
          aria-label={ariaLabel}
          className={cn(
            'relative w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-canvas p-6 text-ink shadow-[0_16px_48px_rgb(0_0_0/0.18)] outline-none',
            className,
          )}
        >
          {children}
          {tombolTutup && (
            <Button slot="close" variant="ghost" size="icon" aria-label="Tutup" className="absolute top-3 right-3 rounded-full text-steel">
              <X size={20} aria-hidden />
            </Button>
          )}
        </DialogPrimitive>
      </ModalPrimitive>
    </ModalOverlayPrimitive>
  );
}

/** Closes the surrounding dialog (RAC close slot). */
function DialogClose({ variant = 'outline', ...props }: ComponentProps<typeof Button>) {
  return <Button slot="close" data-slot="dialog-close" variant={variant} {...props} />;
}

function DialogHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="dialog-header" className={cn('flex flex-col gap-1 pr-10', className)} {...props} />;
}

function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="dialog-footer" className={cn('mt-4 flex flex-wrap gap-2', className)} {...props} />;
}

function DialogTitle({ className, ...props }: Omit<ComponentProps<typeof Heading>, 'slot' | 'className'> & { className?: string }) {
  return (
    <Heading slot="title" data-slot="dialog-title" className={cn('text-lg font-medium tracking-tight text-ink', className)} {...props} />
  );
}

function DialogDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="dialog-description" className={cn('text-sm text-steel', className)} {...props} />;
}

export { Dialog, DialogClose, DialogDescription, DialogFooter, DialogHeader, DialogTitle };
