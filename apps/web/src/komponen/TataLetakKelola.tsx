import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { CaretDown, List } from '@phosphor-icons/react';
import { useJumlahKeputusan } from '../lib/keputusan';
import { useToday } from '../lib/today';
import { GRUP_KELOLA, itemAktif, type GrupMenu, type MenuItem } from './hubKelola';
import { LembarBawah } from './LembarBawah';
import { Button } from './ui/button';

// Kelola shell: desktop-first sidebar that collapses to a top bar on phones.
// Four short groups read top to bottom in the order HR works (decide, team,
// attendance, rules); rarely used screens fold into "Lainnya". The active
// item carries the one canary accent of the shell.
function BarisMenu({
  m,
  aktif,
  jumlah,
  onNavigasi,
}: {
  m: MenuItem;
  aktif: boolean;
  jumlah?: number;
  onNavigasi?: () => void;
}) {
  const Ikon = m.Ikon;
  return (
    <NavLink
      to={m.ke}
      end={m.akhir}
      onClick={onNavigasi}
      aria-current={aktif ? 'page' : undefined}
      className={`baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-lg border-l-4 px-3 text-sm font-medium ${
        aktif ? 'border-brand-yellow bg-yellow-light text-ink' : 'border-transparent text-slate'
      }`}
    >
      <Ikon size={20} weight="duotone" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{m.label}</span>
      {jumlah !== undefined && jumlah > 0 && (
        <span className="rounded-full bg-hairline-soft px-2 py-0.5 text-xs font-semibold text-ink" aria-label={`${jumlah} menunggu`}>
          {jumlah}
        </span>
      )}
    </NavLink>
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
  useEffect(() => setManual(null), [pathname]);
  if (item.length === 0) return null;
  const buka = !grup.lipat || (manual ?? berisiAktif);
  const id = `grup-${grup.id}`;
  return (
    <div className="flex min-w-0 flex-col gap-1 border-t border-hairline-soft pt-2 first:border-t-0 first:pt-0">
      {grup.lipat ? (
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
        <p className="px-3 pt-1 text-xs font-semibold text-steel">{grup.judul}</p>
      )}
      {buka && (
        <div id={id} className="flex flex-col gap-1">
          {item.map((m) => (
            <BarisMenu
              key={m.ke}
              m={m}
              aktif={itemAktif(m, pathname)}
              jumlah={m.lencana === 'keputusan' ? jumlahKeputusan : undefined}
              onNavigasi={onNavigasi}
            />
          ))}
        </div>
      )}
    </div>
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
  return (
    <div className="flex min-h-dvh w-full flex-col bg-canvas md:flex-row">
      {/* Phones: one Menu button opens the grouped nav as a right slideover
          (a bottom sheet on narrow screens), so the groups never crowd a bar. */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline bg-canvas px-4 py-2 md:hidden">
        <p className="text-sm font-semibold text-ink">Kelola</p>
        <Button variant="outline" size="sm" onClick={() => setMenuBuka(true)} aria-haspopup="dialog">
          <List size={20} aria-hidden />
          Menu
        </Button>
      </div>
      <nav aria-label="Kelola" className="sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto border-r border-hairline bg-canvas md:block">
        <div className="flex flex-col gap-2 px-2 py-3">
          <NavLink to="/" className="baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium text-steel">
            Kembali ke layar kru
          </NavLink>
          <DaftarMenu bolehPeran={bolehPeran} financeSaja={financeSaja} hrRekrutmenSaja={hrRekrutmenSaja} pathname={pathname} />
        </div>
      </nav>
      {/* Desktop-first area: content crossfades 150ms, never slides. */}
      <main key={pathname} className="kelola-pudar min-w-0 flex-1 bg-surface px-4 py-4 md:px-6">
        <Outlet />
      </main>
      <LembarBawah sisi="kanan" terbuka={menuBuka} tutup={tutupMenu} judul="Menu Kelola" tutupLuar>
        <nav aria-label="Menu Kelola" className="flex flex-col gap-2 pb-4">
          <DaftarMenu bolehPeran={bolehPeran} financeSaja={financeSaja} hrRekrutmenSaja={hrRekrutmenSaja} pathname={pathname} onNavigasi={tutupMenu} />
        </nav>
      </LembarBawah>
    </div>
  );
}
