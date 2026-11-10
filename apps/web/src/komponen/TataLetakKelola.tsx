import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { ArrowLeft, CaretDown, List } from '@phosphor-icons/react';
import { useJumlahKeputusan } from '../lib/keputusan';
import { useToday } from '../lib/today';
import { GRUP_KELOLA, itemAktif, type GrupMenu, type MenuItem } from './hubKelola';
import { LembarBawah } from './LembarBawah';
import { Button } from './ui/button';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarLebar,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from './ui/sidebar';

// Kelola shell: a desktop sidebar (collapsible to an icon rail) and, on
// phones, a top bar whose Menu button opens the same menu in a drawer.
// Groups read top to bottom in the order HR works (decide, team,
// attendance, payroll, settings); rarely used screens fold into "Lainnya".

function BarisMenu({
  m,
  pathname,
  jumlah,
  onNavigasi,
}: {
  m: MenuItem;
  pathname: string;
  jumlah?: number;
  onNavigasi?: () => void;
}) {
  const Ikon = m.Ikon;
  const aktif = itemAktif(m, pathname);
  const anak = m.anak ?? [];
  // Sub-items fold open while one of them is the current page; a manual
  // toggle lasts until the next navigation.
  const [manual, setManual] = useState<boolean | null>(null);
  useEffect(() => setManual(null), [pathname]);
  const { ciut } = useSidebar();
  const buka = anak.length > 0 && (manual ?? aktif);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        ke={m.ke}
        label={m.label}
        ikon={<Ikon size={20} weight="duotone" aria-hidden />}
        // The parent stays marked when its open sub-list shows the exact page,
        // except on the icon rail, which has no sub-list.
        aktif={aktif && (ciut || !buka)}
        akhir={m.akhir}
        lencana={jumlah}
        onNavigasi={onNavigasi}
      />
      {anak.length > 0 && !ciut && (
        <button
          type="button"
          aria-expanded={buka}
          aria-label={`${buka ? 'Tutup' : 'Buka'} submenu ${m.label}`}
          onClick={() => setManual(!buka)}
          className="baris-tekan absolute top-0 right-0 grid size-11 place-items-center rounded-lg text-steel hover:bg-surface"
        >
          <CaretDown size={16} weight="bold" aria-hidden className={`transition-transform ${buka ? 'rotate-180' : ''}`} />
        </button>
      )}
      {buka && (
        <SidebarMenuSub aria-label={m.label} className="mt-1">
          {anak.map((s) => (
            <li key={s.ke}>
              <SidebarMenuSubButton ke={s.ke} label={s.label} aktif={itemAktif(s, pathname)} onNavigasi={onNavigasi} />
            </li>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  );
}

// A folding group ("Lainnya"): closed by default, open while it holds the
// current route. Manual folds reset on navigation for the same reason.
function Grup({
  grup,
  item,
  pathname,
  jumlahKeputusan,
  onNavigasi,
}: {
  grup: GrupMenu;
  item: MenuItem[];
  pathname: string;
  jumlahKeputusan?: number;
  onNavigasi?: () => void;
}) {
  const berisiAktif = item.some((m) => itemAktif(m, pathname));
  const [manual, setManual] = useState<boolean | null>(null);
  const { ciut } = useSidebar();
  useEffect(() => setManual(null), [pathname]);
  if (item.length === 0) return null;
  // The icon rail has no room for a fold header, so it always lists items.
  const buka = ciut || !grup.lipat || (manual ?? berisiAktif);
  const id = `grup-${grup.id}`;
  return (
    <SidebarGroup>
      {grup.lipat && !ciut ? (
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={id}
          onClick={() => setManual((x) => !(x ?? berisiAktif))}
          className="baris-tekan flex min-h-11 items-center justify-between rounded-lg px-3 text-sm font-semibold text-slate"
        >
          {grup.judul}
          <CaretDown size={16} weight="bold" aria-hidden className={`transition-transform ${buka ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        grup.judul !== '' && <SidebarGroupLabel>{grup.judul}</SidebarGroupLabel>
      )}
      {buka && (
        <SidebarMenu id={id} aria-label={grup.judul || undefined}>
          {item.map((m) => (
            <BarisMenu
              key={m.ke}
              m={m}
              pathname={pathname}
              jumlah={m.lencana === 'keputusan' ? jumlahKeputusan : undefined}
              onNavigasi={onNavigasi}
            />
          ))}
        </SidebarMenu>
      )}
    </SidebarGroup>
  );
}

function DaftarMenu({
  bolehPeran,
  financeSaja,
  hrRekrutmenSaja,
  pathname,
  onNavigasi,
}: {
  bolehPeran: boolean;
  financeSaja: boolean;
  hrRekrutmenSaja: boolean;
  pathname: string;
  onNavigasi?: () => void;
}) {
  // Finance-only users never see the decision inbox, so its HR-only count
  // requests must not fire for them either.
  const jumlahKeputusan = useJumlahKeputusan(!financeSaja && !hrRekrutmenSaja);
  return (
    <>
      {GRUP_KELOLA.map((g) => (
        <Grup
          key={g.id}
          grup={g}
          item={g.item.filter((i) => hrRekrutmenSaja
            ? g.id === 'tim' && i.ke === '/kelola/rekrutmen'
            : (!i.perluPeran || bolehPeran) && (!financeSaja || i.finance === true))}
          pathname={pathname}
          jumlahKeputusan={jumlahKeputusan}
          onNavigasi={onNavigasi}
        />
      ))}
    </>
  );
}

function KepalaSidebar() {
  const { ciut } = useSidebar();
  return (
    <SidebarHeader className={ciut ? 'justify-center px-0' : 'justify-between'}>
      {!ciut && (
        <div className="min-w-0">
          <p className="text-base font-semibold text-ink">Kelola</p>
          <p className="truncate text-xs text-steel">HRIS Laksamana Muda</p>
        </div>
      )}
      <SidebarTrigger />
    </SidebarHeader>
  );
}

function KakiMenu({ nama, onNavigasi }: { nama?: string; onNavigasi?: () => void }) {
  const { ciut } = useSidebar();
  return (
    <>
      {nama && !ciut && <p className="truncate px-3 pt-1 text-xs text-steel">Masuk sebagai <span className="font-semibold text-ink">{nama}</span></p>}
      <NavLink
        to="/"
        onClick={onNavigasi}
        aria-label={ciut ? 'Kembali ke layar kru' : undefined}
        title={ciut ? 'Kembali ke layar kru' : undefined}
        className={`baris-tekan flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-slate hover:bg-surface ${ciut ? 'justify-center' : 'px-3'}`}
      >
        <ArrowLeft size={20} aria-hidden />
        {!ciut && 'Kembali ke layar kru'}
      </NavLink>
    </>
  );
}

export function TataLetakKelola() {
  const { pathname } = useLocation();
  const [menuBuka, setMenuBuka] = useState(false);
  // HR settings membership grants access to Rekrutmen only. Finance sees Run
  // and Laporan, while HRIS module admins and superadmins manage all Kelola screens.
  const today = useToday();
  const financeSaja = today.data?.bolehFinance === true && today.data.bolehKelola !== true;
  const hrRekrutmenSaja = today.data?.lingkup === 'semua' && today.data.bolehKelola !== true && !financeSaja;
  const bolehPeran = financeSaja || (today.data?.lingkup !== undefined && today.data.lingkup !== 'sendiri');
  const tutupMenu = () => setMenuBuka(false);
  const ruteRekrutmen = pathname.startsWith('/kelola/rekrutmen');
  if (today.isSuccess && today.data.bolehKelola !== true && today.data.bolehFinance !== true && !(hrRekrutmenSaja && ruteRekrutmen)) return <Navigate to={hrRekrutmenSaja ? '/kelola/rekrutmen/kebutuhan' : '/'} replace />;
  if (today.isError) return <Navigate to="/" replace />;
  if (!today.isSuccess) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  if (financeSaja) {
    const ruteFinance = ['/kelola/payroll/run', '/kelola/payroll/laporan', '/kelola/payroll/slip'];
    const boleh = ruteFinance.some((r) => pathname === r || pathname.startsWith(`${r}/`));
    if (!boleh) return <Navigate to="/kelola/payroll/run" replace />;
  }
  if (hrRekrutmenSaja && !ruteRekrutmen) return <Navigate to="/kelola/rekrutmen/kebutuhan" replace />;
  const nama = today.data?.siapa?.nama;
  const menu = { bolehPeran, financeSaja, hrRekrutmenSaja, pathname };
  return (
    <SidebarProvider>
      <div className="flex min-h-dvh w-full flex-col bg-canvas md:flex-row">
        {/* Phones: one Menu button opens the same grouped menu in a drawer. */}
        <div className="flex items-center justify-between gap-2 border-b border-hairline bg-canvas px-4 py-2 md:hidden">
          <p className="text-sm font-semibold text-ink">Kelola</p>
          <Button variant="outline" size="sm" onClick={() => setMenuBuka(true)} aria-haspopup="dialog">
            <List size={20} aria-hidden />
            Menu
          </Button>
        </div>
        <Sidebar aria-label="Kelola" className="sticky top-0 hidden md:flex">
          <KepalaSidebar />
          <SidebarContent>
            <DaftarMenu {...menu} />
          </SidebarContent>
          <SidebarFooter>
            <KakiMenu nama={nama} />
          </SidebarFooter>
        </Sidebar>
        {/* Desktop-first area: content crossfades 150ms, never slides. */}
        <main key={pathname} className="kelola-pudar min-w-0 flex-1 bg-surface px-4 py-4 md:px-6">
          <Outlet />
        </main>
        <LembarBawah sisi="kanan" terbuka={menuBuka} tutup={tutupMenu} judul="Menu Kelola" tutupLuar>
          <SidebarLebar>
            <nav aria-label="Menu Kelola" className="flex flex-col gap-2 pb-4">
              <DaftarMenu {...menu} onNavigasi={tutupMenu} />
              <div className="border-t border-hairline-soft pt-2">
                <KakiMenu nama={nama} onNavigasi={tutupMenu} />
              </div>
            </nav>
          </SidebarLebar>
        </LembarBawah>
      </div>
    </SidebarProvider>
  );
}
