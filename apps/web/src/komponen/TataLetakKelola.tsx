import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { ArrowLeft, BookOpenText, CalendarCheck, CaretDown, ClipboardText, FileText, House, List, Money, Tray, Users } from '@phosphor-icons/react';
import { menungguDw, useDw } from '../lib/dw';
import { useJumlahKeputusan } from '../lib/keputusan';
import { useQueryAman } from '../lib/query-aman';
import { klien } from '../lib/api';
import { ringkasKarir as ambilRingkasKarir } from '@laksamana/api';
import { useToday } from '../lib/today';
import { GRUP_KELOLA, itemAktif, type GrupMenu, type MenuItem } from './hubKelola';
import { LembarBawah } from './LembarBawah';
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

// Kelola shell: a desktop sidebar and a role-specific mobile bottom bar.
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
  jumlahKarir,
  onNavigasi,
}: {
  grup: GrupMenu;
  item: MenuItem[];
  pathname: string;
  jumlahKeputusan?: number;
  jumlahKarir?: number;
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
              jumlah={m.lencana === 'keputusan' ? jumlahKeputusan : m.lencana === 'karir' ? jumlahKarir : undefined}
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
  hr,
  financeSaja,
  hrRekrutmenSaja,
  kepalaRosterSaja,
  pathname,
  onNavigasi,
}: {
  bolehPeran: boolean;
  hr: boolean;
  financeSaja: boolean;
  hrRekrutmenSaja: boolean;
  kepalaRosterSaja: boolean;
  pathname: string;
  onNavigasi?: () => void;
}) {
  // Finance-only users never see the decision inbox, so its HR-only count
  // requests must not fire for them either.
  const jumlahKeputusan = useJumlahKeputusan(!financeSaja && !hrRekrutmenSaja && !kepalaRosterSaja);
  const ringkasKarir = useQueryAman(['karir-ringkas'], () =>
    ambilRingkasKarir(klien),
    { enabled: !financeSaja && !kepalaRosterSaja, staleTime: 60_000 },
  );
  // DW waiting for HRD is counted from the DW data this menu already loads
  // (one cached read shared with the DW pages), so the count API stays as is.
  const dw = useDw(!financeSaja && !hrRekrutmenSaja && !kepalaRosterSaja);
  const dwAda = dw.data != null;
  const m = menungguDw(dw.data);
  const dwMenunggu = m.permintaan.length + m.ajuan.length;
  const jumlahBadge = jumlahKeputusan === undefined && dwMenunggu === 0 ? undefined : (jumlahKeputusan ?? 0) + dwMenunggu;
  return (
    <>
      {GRUP_KELOLA.map((g) => (
        <Grup
          key={g.id}
          grup={g}
          item={g.item.filter((i) => hrRekrutmenSaja
            ? g.id === 'tim' && i.ke === '/kelola/rekrutmen'
            : kepalaRosterSaja
              ? g.id === 'kehadiran' && i.ke === '/kelola/roster'
            : (!i.perluPeran || bolehPeran) && (!i.hanyaHr || hr) && (!i.perluDw || dwAda) && (!financeSaja || i.finance === true))}
          pathname={pathname}
          jumlahKeputusan={jumlahBadge}
          jumlahKarir={ringkasKarir.isSuccess && ringkasKarir.data.lamaran_baru > 0 ? ringkasKarir.data.lamaran_baru : undefined}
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
        to="/panduan"
        onClick={onNavigasi}
        aria-label={ciut ? 'Panduan penggunaan' : undefined}
        title={ciut ? 'Panduan penggunaan' : undefined}
        className={`baris-tekan flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-slate hover:bg-surface ${ciut ? 'justify-center' : 'px-3'}`}
      >
        <BookOpenText size={20} weight="duotone" aria-hidden />
        {!ciut && 'Panduan penggunaan'}
      </NavLink>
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
  const kepalaRosterSaja = today.data?.lingkup === 'divisi' && today.data.bolehKelola !== true && !financeSaja;
  const bolehPeran = financeSaja || (today.data?.lingkup !== undefined && today.data.lingkup !== 'sendiri');
  const tutupMenu = () => setMenuBuka(false);
  const ruteRekrutmen = pathname.startsWith('/kelola/rekrutmen');
  const ruteRoster = pathname.startsWith('/kelola/roster');
  if (today.isSuccess && today.data.bolehKelola !== true && today.data.bolehFinance !== true && !(hrRekrutmenSaja && ruteRekrutmen) && !(kepalaRosterSaja && ruteRoster)) return <Navigate to={hrRekrutmenSaja ? '/kelola/rekrutmen/kebutuhan' : '/'} replace />;
  if (today.isError || today.data?.jenis === 'DW') return <Navigate to="/" replace />;
  if (!today.isSuccess) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  if (financeSaja) {
    const ruteFinance = ['/kelola/payroll/run', '/kelola/payroll/laporan', '/kelola/payroll/slip'];
    const boleh = ruteFinance.some((r) => pathname === r || pathname.startsWith(`${r}/`));
    if (!boleh) return <Navigate to="/kelola/payroll/run" replace />;
  }
  if (hrRekrutmenSaja && !ruteRekrutmen) return <Navigate to="/kelola/rekrutmen/kebutuhan" replace />;
  if (kepalaRosterSaja && !ruteRoster) return <Navigate to="/kelola/roster" replace />;
  const nama = today.data?.siapa?.nama;
  const menu = { bolehPeran, hr: today.data?.lingkup === 'semua', financeSaja, hrRekrutmenSaja, kepalaRosterSaja, pathname };
  return (
    <SidebarProvider>
      <div className="flex min-h-dvh w-full flex-col bg-canvas [--tinggi-nav-kelola:calc(4rem+1px+env(safe-area-inset-bottom))] md:flex-row md:[--tinggi-nav-kelola:0px]">
        <div className="flex items-center justify-between gap-2 border-b border-hairline bg-canvas px-4 py-2 md:hidden">
          <p className="text-sm font-semibold text-ink">Kelola</p>
          {nama && <p className="truncate text-xs text-steel">{nama}</p>}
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
        <main key={pathname} className="kelola-pudar min-w-0 flex-1 bg-surface px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-6 md:pb-4">
          <Outlet />
        </main>
        <NavigasiKelolaMobile {...menu} menuBuka={menuBuka} bukaMenu={() => setMenuBuka(true)} />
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

function NavigasiKelolaMobile({
  bolehPeran,
  financeSaja,
  hrRekrutmenSaja,
  kepalaRosterSaja,
  pathname,
  menuBuka,
  bukaMenu,
}: {
  bolehPeran: boolean;
  financeSaja: boolean;
  hrRekrutmenSaja: boolean;
  kepalaRosterSaja: boolean;
  pathname: string;
  menuBuka: boolean;
  bukaMenu: () => void;
}) {
  const tab: MenuItem[] = kepalaRosterSaja
    ? [{ ke: '/kelola/roster', label: 'Roster', Ikon: CalendarCheck, akhir: true }]
    : financeSaja
    ? [
      { ke: '/kelola/payroll/run', label: 'Gaji', Ikon: Money, juga: ['/kelola/payroll/slip'] },
      { ke: '/kelola/payroll/laporan', label: 'Laporan', Ikon: FileText },
    ]
    : hrRekrutmenSaja
      ? [
        { ke: '/kelola/rekrutmen/kebutuhan', label: 'Kebutuhan', Ikon: ClipboardText },
        { ke: '/kelola/rekrutmen/lamaran', label: 'Lamaran', Ikon: Users },
      ]
      : [
        { ke: '/kelola', label: 'Ringkasan', Ikon: House, akhir: true },
        { ke: '/kelola/keputusan', label: 'Persetujuan', Ikon: Tray, juga: ['/kelola/riwayat'] },
        ...(bolehPeran ? [{ ke: '/kelola/karyawan', label: 'Tim', Ikon: Users, juga: ['/kelola/organisasi', '/kelola/delegasi', '/kelola/dw', '/kelola/roster', '/kelola/shift'] }] : []),
      ];
  const menuAktif = menuBuka || !tab.some((t) => itemAktif(t, pathname));
  const kelas = (aktif: boolean) => `flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[11px] leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${aktif ? 'bg-primary text-on-primary' : 'text-steel hover:bg-surface'}`;
  return (
    <nav aria-label="Navigasi Kelola" className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className={`mx-auto grid max-w-xl gap-1 px-2 py-2 ${tab.length === 1 ? 'grid-cols-2' : tab.length === 3 ? 'grid-cols-4' : 'grid-cols-3'}`}>
        {tab.map((t) => {
          const aktif = !menuBuka && itemAktif(t, pathname);
          return (
            <Link key={t.ke} to={t.ke} aria-current={aktif ? 'page' : undefined} className={kelas(aktif)}>
              <t.Ikon size={22} weight={aktif ? 'fill' : 'regular'} aria-hidden />
              {t.label}
            </Link>
          );
        })}
        <button type="button" onClick={bukaMenu} aria-haspopup="dialog" aria-expanded={menuBuka} className={kelas(menuAktif)}>
          <List size={22} weight="bold" aria-hidden />
          Menu
        </button>
      </div>
    </nav>
  );
}
