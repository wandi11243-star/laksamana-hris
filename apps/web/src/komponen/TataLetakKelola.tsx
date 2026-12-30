import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { BookOpenText, CalendarCheck, ClipboardText, FileText, House, List, Money, Power, Tray, Users } from '@phosphor-icons/react';
import { menungguDw, useDw } from '../lib/dw';
import { useJumlahKeputusan } from '../lib/keputusan';
import { useQueryAman } from '../lib/query-aman';
import { klien } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useSuperadmin } from '../lib/akses';
import { grupHalamanKelola, tertutup } from '../lib/halaman-akses';
import { HalamanDitutup } from './HalamanDitutup';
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
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from './ui/sidebar';

// Kelola shell, laid out like Office: a sidebar on the left, a top bar with
// the menu button over the content, and on phones a bottom bar plus drawer.
// Groups read top to bottom in the order HR works.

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
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        ke={m.ke}
        label={m.label}
        ikon={<Ikon size={20} aria-hidden />}
        aktif={itemAktif(m, pathname)}
        akhir={m.akhir}
        lencana={jumlah}
        onNavigasi={onNavigasi}
      />
    </SidebarMenuItem>
  );
}

function Grup({
  grup,
  item,
  pathname,
  tertutup,
  alihkan,
  jumlahKeputusan,
  jumlahKarir,
  onNavigasi,
}: {
  grup: GrupMenu;
  item: MenuItem[];
  pathname: string;
  tertutup: boolean;
  alihkan: () => void;
  jumlahKeputusan?: number;
  jumlahKarir?: number;
  onNavigasi?: () => void;
}) {
  const { ciut } = useSidebar();
  if (item.length === 0) return null;
  // The icon rail has no room for a fold header, so it always lists items.
  const buka = ciut || !tertutup;
  const id = `grup-${grup.id}`;
  return (
    <SidebarGroup>
      {!ciut && (
        <SidebarGroupLabel buka={buka} aria-controls={id} onClick={alihkan}>
          {grup.judul}
        </SidebarGroupLabel>
      )}
      {buka && (
        <SidebarMenu id={id} aria-label={grup.judul}>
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

// Every group starts open; the ones a person folds are remembered per user, as
// in Office. Arriving on a screen reopens its group.
function useGrupTertutup(pengguna: string, pathname: string) {
  const kunci = `kelola-nav-grup:${pengguna}`;
  const grupAktif = GRUP_KELOLA.find((g) => g.item.some((i) => itemAktif(i, pathname)))?.id;
  const [tutup, setTutup] = useState<string[]>(() => bacaGrupTutup(kunci).filter((id) => id !== grupAktif));
  useEffect(() => {
    if (grupAktif) setTutup((lama) => (lama.includes(grupAktif) ? lama.filter((id) => id !== grupAktif) : lama));
  }, [pathname, grupAktif]);
  const alihkan = (id: string) => {
    const baru = tutup.includes(id) ? tutup.filter((x) => x !== id) : [...tutup, id];
    setTutup(baru);
    try {
      window.localStorage.setItem(kunci, JSON.stringify(baru));
    } catch {
      // Private mode or blocked storage: the menu still works for this visit.
    }
  };
  return { tutup, alihkan };
}

function bacaGrupTutup(kunci: string): string[] {
  try {
    const nilai: unknown = JSON.parse(window.localStorage.getItem(kunci) ?? '[]');
    return Array.isArray(nilai) ? nilai.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function DaftarMenu({
  bolehPeran,
  hr,
  financeSaja,
  hrRekrutmenSaja,
  kepalaRosterSaja,
  izinSaja,
  pathname,
  pengguna,
  ditutup,
  superadmin,
  onNavigasi,
}: {
  bolehPeran: boolean;
  hr: boolean;
  financeSaja: boolean;
  hrRekrutmenSaja: boolean;
  kepalaRosterSaja: boolean;
  izinSaja: boolean;
  pathname: string;
  pengguna: string;
  ditutup: string[];
  superadmin: boolean;
  onNavigasi?: () => void;
}) {
  const { tutup, alihkan } = useGrupTertutup(pengguna, pathname);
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
          item={g.item.filter((i) => !ditutup.includes(i.ke) && (!i.hanyaSuper || superadmin)).filter((i) => izinSaja && (i.ke === '/kelola/keputusan' || i.ke === '/kelola/dw') ? true : hrRekrutmenSaja
            ? g.id === 'tim' && i.ke === '/kelola/rekrutmen'
            : kepalaRosterSaja
              ? g.id === 'kehadiran' && i.ke === '/kelola/roster'
            : izinSaja ? false
            : (!i.perluPeran || bolehPeran) && (!i.hanyaHr || hr) && (!i.perluDw || dwAda) && (!financeSaja || i.finance === true))}
          pathname={pathname}
          tertutup={tutup.includes(g.id)}
          alihkan={() => alihkan(g.id)}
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
    <SidebarHeader>
      <Link to="/kelola" aria-label="Laksamana HRIS, beranda Kelola" className={`flex min-w-0 items-center gap-3 rounded-field ${ciut ? 'size-11 justify-center' : ''}`}>
        <img src="/ikon-192.png" alt="" width={44} height={44} className={`shrink-0 object-contain ${ciut ? 'size-9' : 'size-11'}`} />
        {!ciut && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-display text-lg font-extrabold tracking-tight text-gold-deep">Laksamana HRIS</span>
            <span className="mt-0.5 block truncate text-[12px] font-semibold tracking-[0.18em] text-slate uppercase">Kelola</span>
          </span>
        )}
      </Link>
    </SidebarHeader>
  );
}

function TautanKaki({ ke, label, ikon, onNavigasi }: { ke: string; label: string; ikon: ReactNode; onNavigasi?: () => void }) {
  const { ciut } = useSidebar();
  return (
    <NavLink
      to={ke}
      end
      onClick={onNavigasi}
      aria-label={ciut ? label : undefined}
      title={ciut ? label : undefined}
      className={`baris-tekan flex min-h-11 items-center rounded-field text-sm font-semibold capitalize text-slate hover:bg-canvas/60 hover:text-ink md:min-h-10 ${ciut ? 'mx-auto size-11 justify-center' : 'gap-2.5 px-4'}`}
    >
      {ikon}
      {!ciut && label}
    </NavLink>
  );
}

// The user at the foot of the menu, as in Office: initials, name, role and the
// power button.
function Akun({ nama, peran, onNavigasi }: { nama: string; peran: string; onNavigasi?: () => void }) {
  const { ciut } = useSidebar();
  const { keluar } = useAuth();
  const inisial = nama.split(/\s+/).map((k) => k[0]).join('').slice(0, 2).toUpperCase();
  const profil = (
    <Link to="/profil" onClick={onNavigasi} aria-label={`Profil ${nama}`} title={ciut ? nama : undefined} className={`flex min-h-11 min-w-0 items-center gap-2.5 rounded-field ${ciut ? 'justify-center' : 'flex-1'}`}>
      <span aria-hidden className={`grid shrink-0 place-items-center rounded-field bg-ink text-[13px] font-bold text-white ${ciut ? 'size-11' : 'size-9'}`}>{inisial}</span>
      {!ciut && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold text-ink">{nama}</span>
          <span className="block truncate text-xs text-slate">{peran}</span>
        </span>
      )}
    </Link>
  );
  return (
    <div className={`flex items-center border-t border-ink/5 ${ciut ? 'justify-center p-2.5' : 'gap-2.5 p-4'}`}>
      {profil}
      {!ciut && <button type="button" onClick={() => void keluar()} aria-label="Keluar" title="Keluar" className="baris-tekan relative grid size-7 shrink-0 place-items-center rounded-field bg-canvas text-ink ring-1 ring-hairline ring-inset before:absolute before:-inset-2 hover:bg-surface">
        <Power size={16} aria-hidden />
      </button>}
    </div>
  );
}

function KakiMenu({ nama, peran, onNavigasi }: { nama?: string; peran: string; onNavigasi?: () => void }) {
  const { ciut } = useSidebar();
  return (
    <>
      <div className={`flex flex-col pt-2 pb-3 ${ciut ? 'gap-1 px-2.5' : 'px-4'}`}>
        <TautanKaki ke="/" label="Beranda saya" ikon={<House size={ciut ? 20 : 16} aria-hidden />} onNavigasi={onNavigasi} />
        <TautanKaki ke="/panduan" label="Panduan penggunaan" ikon={<BookOpenText size={ciut ? 20 : 16} aria-hidden />} onNavigasi={onNavigasi} />
      </div>
      {nama && <Akun nama={nama} peran={peran} onNavigasi={onNavigasi} />}
    </>
  );
}

export function TataLetakKelola() {
  const { pathname } = useLocation();
  const [menuBuka, setMenuBuka] = useState(false);
  // HR settings membership grants access to Rekrutmen only. Finance sees Run
  // and Laporan, while HRIS module admins and superadmins manage all Kelola screens.
  const today = useToday();
  const { superadmin } = useSuperadmin(today.data?.bolehKelola === true);
  const financeSaja = today.data?.bolehFinance === true && today.data.bolehKelola !== true;
  const hrRekrutmenSaja = today.data?.lingkup === 'semua' && today.data.bolehKelola !== true && !financeSaja;
  const kepalaRosterSaja = today.data?.lingkup === 'divisi' && today.data.bolehKelola !== true && !financeSaja;
  // A Kelola Akses grant opens only the screens where attendance is changed.
  const izinSaja = today.data?.bolehUbahAbsen === true && today.data.bolehKelola !== true && !financeSaja;
  const ruteAbsen = ['/kelola/dw', '/kelola/keputusan', '/kelola/riwayat/koreksi-absen'].some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const bolehPeran = financeSaja || (today.data?.lingkup !== undefined && today.data.lingkup !== 'sendiri');
  const tutupMenu = () => setMenuBuka(false);
  const ruteRekrutmen = pathname.startsWith('/kelola/rekrutmen');
  const ruteRoster = pathname.startsWith('/kelola/roster');
  if (today.isSuccess && today.data.bolehKelola !== true && today.data.bolehFinance !== true && !(hrRekrutmenSaja && ruteRekrutmen) && !(kepalaRosterSaja && ruteRoster) && !(izinSaja && ruteAbsen)) return <Navigate to={hrRekrutmenSaja ? '/kelola/rekrutmen/kebutuhan' : '/'} replace />;
  if (today.isError || today.data?.jenis === 'DW') return <Navigate to="/" replace />;
  if (!today.isSuccess) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  if (financeSaja) {
    const ruteFinance = ['/kelola/payroll/run', '/kelola/payroll/laporan', '/kelola/payroll/slip'];
    const boleh = ruteFinance.some((r) => pathname === r || pathname.startsWith(`${r}/`));
    if (!boleh) return <Navigate to="/kelola/payroll/run" replace />;
  }
  if (hrRekrutmenSaja && !ruteRekrutmen && !(izinSaja && ruteAbsen)) return <Navigate to="/kelola/rekrutmen/kebutuhan" replace />;
  if (kepalaRosterSaja && !ruteRoster && !(izinSaja && ruteAbsen)) return <Navigate to="/kelola/roster" replace />;
  const nama = today.data?.siapa?.nama;
  const peran = financeSaja ? 'Finance' : hrRekrutmenSaja ? 'HR Rekrutmen' : kepalaRosterSaja ? 'Kepala Divisi' : today.data?.lingkup === 'semua' ? 'HR' : 'Admin HRIS';
  const menu = { izinSaja, bolehPeran, hr: today.data?.lingkup === 'semua', financeSaja, hrRekrutmenSaja, kepalaRosterSaja, pathname, pengguna: today.data?.siapa?.id ?? 'anon', ditutup: today.data?.halamanDitutup ?? [], superadmin };
  const halamanTutup = tertutup(pathname, menu.ditutup);
  // A closed Beranda sends the person on to the first page still open.
  const pertama = grupHalamanKelola().flatMap((g) => g.halaman).find((h) => !menu.ditutup.includes(h.kunci))?.kunci;
  if (halamanTutup && pathname === '/kelola' && pertama) return <Navigate to={pertama} replace />;
  return (
    <SidebarProvider>
      <div className="flex min-h-dvh w-full flex-col bg-surface [--tinggi-nav-kelola:calc(4rem+1px+env(safe-area-inset-bottom))] md:flex-row md:[--tinggi-nav-kelola:0px]">
        <Sidebar aria-label="Kelola" className="sticky top-0 hidden md:flex">
          <KepalaSidebar />
          <SidebarContent>
            <DaftarMenu {...menu} />
          </SidebarContent>
          <SidebarFooter>
            <KakiMenu nama={nama} peran={peran} />
          </SidebarFooter>
        </Sidebar>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-2.5 bg-surface/90 px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur-sm md:px-5 md:pt-3 md:pb-2">
            <SidebarTrigger className="hidden md:grid" />
            <Link to="/kelola" aria-label="Beranda Kelola" className="grid size-11 shrink-0 place-items-center rounded-field md:hidden">
              <img src="/ikon-192.png" alt="" width={32} height={32} className="size-8" />
            </Link>
            <p className="min-w-0 flex-1 truncate font-display text-base font-extrabold text-gold-deep md:hidden">Laksamana HRIS</p>
            {nama && <p className="max-w-[40%] truncate text-xs text-slate md:hidden">{nama}</p>}
          </header>
          {/* Desktop-first area: content crossfades 150ms, never slides. */}
          <Suspense fallback={<main className="min-w-0 flex-1" />}>
            <main key={pathname} className="kelola-pudar min-w-0 flex-1 px-4 pt-3 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-8 md:pt-2 md:pb-12">
              {halamanTutup ? <HalamanDitutup /> : <Outlet />}
            </main>
          </Suspense>
        </div>
        <NavigasiKelolaMobile {...menu} menuBuka={menuBuka} bukaMenu={() => setMenuBuka(true)} />
        <LembarBawah sisi="kanan" terbuka={menuBuka} tutup={tutupMenu} judul="Menu Kelola" tutupLuar>
          <SidebarLebar>
            <nav aria-label="Menu Kelola" className="flex flex-col gap-2 pb-4">
              <DaftarMenu {...menu} onNavigasi={tutupMenu} />
              <div className="pt-3">
                <KakiMenu nama={nama} peran={peran} onNavigasi={tutupMenu} />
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
  izinSaja,
  pathname,
  menuBuka,
  bukaMenu,
  ditutup,
}: {
  bolehPeran: boolean;
  financeSaja: boolean;
  hrRekrutmenSaja: boolean;
  kepalaRosterSaja: boolean;
  izinSaja: boolean;
  pathname: string;
  menuBuka: boolean;
  bukaMenu: () => void;
  ditutup: string[];
}) {
  const semuaTab: MenuItem[] = izinSaja
    ? [
      { ke: '/kelola/keputusan', label: 'Persetujuan', Ikon: Tray, juga: ['/kelola/riwayat'] },
      { ke: '/kelola/dw', label: 'Parttime', Ikon: Users },
    ]
    : kepalaRosterSaja
    ? [{ ke: '/kelola/roster', label: 'Roster', Ikon: CalendarCheck, akhir: true }]
    : financeSaja
    ? [
      { ke: '/kelola/payroll/run', label: 'Gaji', Ikon: Money, juga: ['/kelola/payroll/slip'] },
      { ke: '/kelola/payroll/laporan', label: 'Laporan', Ikon: FileText },
    ]
    : hrRekrutmenSaja
      ? [
        { ke: '/kelola/rekrutmen/kebutuhan', label: 'Pengajuan', Ikon: ClipboardText, juga: ['/kelola/rekrutmen/lowongan'] },
        { ke: '/kelola/rekrutmen/lamaran', label: 'Pipeline', Ikon: Users },
      ]
      : [
        { ke: '/kelola', label: 'Ringkasan', Ikon: House, akhir: true },
        { ke: '/kelola/keputusan', label: 'Persetujuan', Ikon: Tray, juga: ['/kelola/riwayat'] },
        ...(bolehPeran ? [{ ke: '/kelola/karyawan', label: 'Tim', Ikon: Users, juga: ['/kelola/organisasi', '/kelola/delegasi', '/kelola/dw', '/kelola/roster', '/kelola/shift'] }] : []),
      ];
  const tab = semuaTab.filter((t) => !ditutup.includes(t.ke));
  const menuAktif = menuBuka || !tab.some((t) => itemAktif(t, pathname));
  const kelas = (aktif: boolean) => `flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-field px-1 py-1.5 text-[12.5px] leading-none font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${aktif ? 'bg-gold-soft font-semibold text-gold-deep' : 'text-steel hover:bg-surface'}`;
  return (
    <nav aria-label="Navigasi Kelola" className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto grid max-w-xl gap-1 px-2 py-2" style={{ gridTemplateColumns: `repeat(${tab.length + 1}, minmax(0, 1fr))` }}>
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
