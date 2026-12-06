import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { CaretDown, List } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

// The Office sidebar (laksamana-office-vue AppSidebar) on the shadcn/ui
// anatomy: brand, folding groups, white active card, user at the foot. Plain
// landmarks and router links, no extra primitive library.
// Only the desktop sidebar collapses to an icon rail; the phone drawer
// renders the same menu through <SidebarLebar> so it is always full width.

const KUNCI_CIUT = 'kelola-sidebar-ciut';

type KeadaanSidebar = { ciut: boolean; ubahCiut: () => void };

const KonteksSidebar = createContext<KeadaanSidebar>({ ciut: false, ubahCiut: () => {} });

function bacaCiut(): boolean {
  try {
    return window.localStorage.getItem(KUNCI_CIUT) === '1';
  } catch {
    return false;
  }
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [ciut, setCiut] = useState(bacaCiut);
  const ubahCiut = () =>
    setCiut((lama) => {
      const baru = !lama;
      try {
        window.localStorage.setItem(KUNCI_CIUT, baru ? '1' : '0');
      } catch {
        // Private mode or blocked storage: the choice just lasts this visit.
      }
      return baru;
    });
  return <KonteksSidebar.Provider value={{ ciut, ubahCiut }}>{children}</KonteksSidebar.Provider>;
}

/** Forces the expanded layout, for the phone drawer. */
export function SidebarLebar({ children }: { children: ReactNode }) {
  return <KonteksSidebar.Provider value={{ ciut: false, ubahCiut: () => {} }}>{children}</KonteksSidebar.Provider>;
}

export function useSidebar() {
  return useContext(KonteksSidebar);
}

export function Sidebar({ className, ...props }: ComponentProps<'nav'>) {
  const { ciut } = useSidebar();
  const { pathname } = useLocation();
  const ref = useRef<HTMLElement | null>(null);
  // Keep the current page visible in a long menu after navigating or
  // opening a deep link.
  useEffect(() => {
    ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [pathname, ciut]);
  return (
    <nav
      ref={ref}
      data-ciut={ciut || undefined}
      className={cn(
        'flex h-dvh shrink-0 flex-col bg-shell transition-[width] duration-200',
        ciut ? 'w-[76px]' : 'w-[248px]',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>) {
  const { ciut } = useSidebar();
  return <div className={cn('flex shrink-0 items-center', ciut ? 'justify-center px-2.5 pt-5 pb-4' : 'px-5 pt-6 pb-3', className)} {...props} />;
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>) {
  const { ciut } = useSidebar();
  return <div className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-3', ciut ? 'px-2.5' : 'px-4', className)} {...props} />;
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex shrink-0 flex-col', className)} {...props} />;
}

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>) {
  const { ciut } = useSidebar();
  return <div className={cn('flex min-w-0 flex-col', ciut && 'border-t border-hairline py-2 first:border-t-0 first:pt-0', className)} {...props} />;
}

/** The small capital heading of a group; it folds the group. */
export function SidebarGroupLabel({ buka, className, children, ...props }: ComponentProps<'button'> & { buka: boolean }) {
  return (
    <button
      type="button"
      aria-expanded={buka}
      className={cn('flex min-h-11 w-full items-end justify-between gap-2 rounded-xl px-4 pt-4 pb-2 text-left text-[12.5px] font-bold tracking-wider text-stone uppercase hover:text-slate', className)}
      {...props}
    >
      <span>{children}</span>
      <CaretDown size={16} aria-hidden className={cn('shrink-0 transition-transform duration-200', buka && 'rotate-180')} />
    </button>
  );
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>) {
  return <ul className={cn('flex flex-col gap-1', className)} {...props} />;
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<'li'>) {
  return <li className={cn('relative min-w-0', className)} {...props} />;
}

type PropsTombolMenu = {
  ke: string;
  label: string;
  ikon: ReactNode;
  aktif: boolean;
  akhir?: boolean;
  lencana?: number;
  onNavigasi?: () => void;
};

const kelasLencana = 'grid min-h-5 min-w-5 place-items-center rounded-full bg-coral-dark px-1 text-[12.5px] leading-none font-bold text-white';

/** One menu row. Collapsed, it shows the icon with the label as its accessible name and tooltip. */
export function SidebarMenuButton({ ke, label, ikon, aktif, akhir, lencana, onNavigasi }: PropsTombolMenu) {
  const { ciut } = useSidebar();
  const adaLencana = lencana !== undefined && lencana > 0;
  return (
    <NavLink
      to={ke}
      end={akhir}
      onClick={onNavigasi}
      aria-current={aktif ? 'page' : false}
      aria-label={ciut ? (adaLencana ? `${label}, ${lencana} menunggu` : label) : undefined}
      title={ciut ? label : undefined}
      className={cn(
        'baris-tekan relative flex items-center rounded-xl text-[14px] leading-snug capitalize text-slate',
        ciut ? 'mx-auto size-11 justify-center' : 'min-h-11 gap-3 px-4 py-2.5 md:min-h-10',
        aktif ? 'bg-canvas font-semibold shadow-panel' : 'font-medium hover:bg-canvas/60 hover:text-ink',
      )}
    >
      <span className={cn('shrink-0', aktif ? 'text-gold-deep' : ciut ? 'text-slate' : 'text-stone')}>{ikon}</span>
      {!ciut && <span className="min-w-0 flex-1">{label}</span>}
      {adaLencana &&
        (ciut ? (
          <span aria-hidden className={cn(kelasLencana, 'absolute -top-0.5 -right-0.5 text-[12px]')}>
            {lencana}
          </span>
        ) : (
          <span className={kelasLencana} aria-label={`${lencana} menunggu`}>
            {lencana}
          </span>
        ))}
    </NavLink>
  );
}

export function SidebarTrigger({ className }: { className?: string }) {
  const { ciut, ubahCiut } = useSidebar();
  return (
    <button
      type="button"
      onClick={ubahCiut}
      aria-expanded={!ciut}
      aria-label={ciut ? 'Lebarkan menu' : 'Ciutkan menu'}
      title={ciut ? 'Lebarkan menu' : 'Ciutkan menu'}
      className={cn('baris-tekan grid size-11 shrink-0 place-items-center rounded-field text-ink hover:bg-shell', className)}
    >
      <List size={22} aria-hidden />
    </button>
  );
}
