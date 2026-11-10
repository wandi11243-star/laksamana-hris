import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';
import { SidebarSimple } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

// Sidebar building blocks after the shadcn/ui Sidebar anatomy (Provider,
// Sidebar, Header, Content, Group, Menu, MenuSub, Footer, Trigger), kept
// small: plain landmarks and router links, no extra primitive library.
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
  // Keep the current page visible in a long menu (e.g. a Pengaturan topic
  // below the fold) after navigating or opening a deep link.
  useEffect(() => {
    ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [pathname, ciut]);
  return (
    <nav
      ref={ref}
      data-ciut={ciut || undefined}
      className={cn(
        'flex h-dvh shrink-0 flex-col border-r border-hairline bg-canvas transition-[width] duration-150',
        ciut ? 'w-[72px]' : 'w-64',
        className,
      )}
      {...props}
    />
  );
}

export function SidebarHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex min-h-16 shrink-0 items-center gap-2 border-b border-hairline-soft px-3', className)} {...props} />;
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-2 py-3', className)} {...props} />;
}

export function SidebarFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex shrink-0 flex-col gap-1 border-t border-hairline-soft px-2 py-2', className)} {...props} />;
}

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex min-w-0 flex-col gap-1 border-t border-hairline-soft pt-2 first:border-t-0 first:pt-0', className)} {...props} />;
}

export function SidebarGroupLabel({ className, ...props }: ComponentProps<'p'>) {
  const { ciut } = useSidebar();
  if (ciut) return null;
  return <p className={cn('px-3 pt-1 text-xs font-semibold text-steel', className)} {...props} />;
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

/** One top-level menu row. Collapsed, it shows the icon with the label as its accessible name and tooltip. */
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
        'baris-tekan relative flex min-h-11 items-center gap-2 rounded-lg border-l-4 text-sm font-medium md:min-h-10',
        ciut ? 'justify-center px-0' : 'px-3',
        aktif ? 'border-brand-yellow bg-yellow-light text-ink' : 'border-transparent text-slate hover:bg-surface',
      )}
    >
      {ikon}
      {!ciut && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {adaLencana &&
        (ciut ? (
          <span aria-hidden className="absolute top-1 right-2 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 font-semibold text-on-dark">
            {lencana}
          </span>
        ) : (
          <span className="rounded-full bg-hairline-soft px-2 py-0.5 text-xs font-semibold text-ink" aria-label={`${lencana} menunggu`}>
            {lencana}
          </span>
        ))}
    </NavLink>
  );
}

export function SidebarMenuSub({ className, ...props }: ComponentProps<'ul'>) {
  const { ciut } = useSidebar();
  if (ciut) return null;
  return <ul className={cn('ml-6 flex flex-col gap-0.5 border-l border-hairline pl-2', className)} {...props} />;
}

export function SidebarMenuSubButton({
  ke,
  label,
  aktif,
  onNavigasi,
}: {
  ke: string;
  label: string;
  aktif: boolean;
  onNavigasi?: () => void;
}) {
  return (
    <NavLink
      to={ke}
      onClick={onNavigasi}
      aria-current={aktif ? 'page' : false}
      className={cn(
        'baris-tekan flex min-h-10 items-center rounded-lg px-3 text-sm md:min-h-9',
        aktif ? 'bg-yellow-light font-semibold text-ink' : 'text-slate hover:bg-surface',
      )}
    >
      <span className="min-w-0 truncate">{label}</span>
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
      className={cn('baris-tekan grid size-11 shrink-0 place-items-center rounded-lg text-slate hover:bg-surface', className)}
    >
      <SidebarSimple size={20} aria-hidden />
    </button>
  );
}
