import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { CaretDown, List, SquaresFour } from '@phosphor-icons/react';
import type { TodayResponse } from '@laksamana/api';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { HUB_KELOLA, type Hub, type HubItem } from './hubKelola';
import { LembarBawah } from './LembarBawah';
import { Button } from './ui/button';

// Kelola shell: desktop-first sidebar that collapses to a top bar on phones.
// 22 entries read as 4 collapsible hubs, ordered by how often HR opens them
// (daily work first, rarely-touched config last), instead of one flat scan.
// Antrean, pengajuan and tiket stay fully usable on phones; the rest is
// readable there (brief 16 Okt 2026).
function BarisMenu({
  ke,
  label,
  Ikon,
  akhir,
  onNavigasi,
}: {
  ke: string;
  label: string;
  Ikon: HubItem['Ikon'];
  akhir?: boolean;
  onNavigasi?: () => void;
}) {
  return (
    <NavLink
      key={ke}
      to={ke}
      end={akhir}
      onClick={onNavigasi}
      className={({ isActive }) =>
        `baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium ${
          isActive ? 'bg-primary text-on-primary' : 'text-steel'
        }`
      }
    >
      <Ikon size={20} weight="duotone" aria-hidden />
      {label}
    </NavLink>
  );
}

// One hub = one title link plus its own fold toggle. A single click on
// the title goes to the hub's main entry; the chevron only folds the
// sub-list. Manual folds reset on navigation, so the group holding the
// current route always opens with context instead of hiding it.
function GrupHub({
  hub,
  item,
  berisiAktif,
  pathname,
  onNavigasi,
}: {
  hub: Hub;
  item: HubItem[];
  berisiAktif: boolean;
  pathname: string;
  onNavigasi?: () => void;
}) {
  const [manual, setManual] = useState<boolean | null>(null);
  useEffect(() => setManual(null), [pathname]);
  const buka = manual ?? berisiAktif;
  if (item.length === 0) return null;
  const utama = item[0]!;
  const Ikon = hub.Ikon;
  const id = `hub-${hub.id}`;
  return (
    <div className="min-w-0">
      <div className="flex min-h-11 items-center gap-1 rounded-full px-3">
        <NavLink
          to={utama.ke}
          onClick={onNavigasi}
          className="baris-tekan flex min-w-0 flex-1 items-center gap-2 text-sm font-medium text-steel"
        >
          <Ikon size={20} weight="duotone" aria-hidden />
          <span className={`min-w-0 flex-1 truncate ${berisiAktif ? 'font-semibold text-ink' : ''}`}>{hub.judul}</span>
        </NavLink>
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={id}
          aria-label={buka ? `Tutup ${hub.judul}` : `Buka ${hub.judul}`}
          onClick={() => setManual((m) => !(m ?? berisiAktif))}
          className="baris-tekan grid size-11 shrink-0 place-items-center rounded-full text-steel"
        >
          <CaretDown size={16} weight="bold" aria-hidden className={`transition-transform ${buka ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {buka && (
        <div id={id} className="flex flex-col gap-1 pb-1 pl-4">
          {item.map((m) => (
            <BarisMenu key={m.ke} ke={m.ke} label={m.label} Ikon={m.Ikon} onNavigasi={onNavigasi} />
          ))}
        </div>
      )}
    </div>
  );
}

function DaftarHub({
  bolehPeran,
  pathname,
  onNavigasi,
}: {
  bolehPeran: boolean;
  pathname: string;
  onNavigasi?: () => void;
}) {
  return (
    <>
      <BarisMenu ke="/kelola" label="Dasbor" Ikon={SquaresFour} akhir onNavigasi={onNavigasi} />
      {HUB_KELOLA.map((hub) => {
        const item = hub.item.filter((i) => !i.perluPeran || bolehPeran);
        const berisiAktif = item.some((i) => pathname === i.ke || pathname.startsWith(`${i.ke}/`));
        return <GrupHub key={hub.id} hub={hub} item={item} berisiAktif={berisiAktif} pathname={pathname} onNavigasi={onNavigasi} />;
      })}
    </>
  );
}

export function TataLetakKelola() {
  const { pathname } = useLocation();
  const [menuBuka, setMenuBuka] = useState(false);
  // /kelola is reserved for HRIS module admins and superadmins. HR settings
  // membership and division-head scope grant their own functions only.
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehPeran = today.data?.lingkup !== undefined && today.data.lingkup !== 'sendiri';
  const tutupMenu = () => setMenuBuka(false);
  if (today.isSuccess && today.data.bolehKelola !== true) return <Navigate to="/" replace />;
  if (today.isError) return <Navigate to="/" replace />;
  if (!today.isSuccess) return <p role="status" className="p-6 text-sm text-steel">Memeriksa akses…</p>;
  return (
    <div className="flex min-h-dvh w-full flex-col bg-canvas md:flex-row">
      {/* Phones: one Menu button opens the grouped nav as a right slideover
          (a bottom sheet on narrow screens), so 22 pills never crowd a bar. */}
      <div className="flex items-center justify-between gap-2 border-b border-hairline bg-canvas px-4 py-2 md:hidden">
        <p className="text-sm font-semibold text-ink">Kelola</p>
        <Button variant="outline" size="sm" onClick={() => setMenuBuka(true)} aria-haspopup="dialog">
          <List size={20} aria-hidden />
          Menu
        </Button>
      </div>
      <nav aria-label="Kelola" className="sticky top-0 hidden h-dvh w-60 shrink-0 overflow-y-auto border-r border-hairline bg-canvas md:block">
        <div className="flex flex-col gap-1 px-2 py-2">
          <NavLink to="/" className="baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-steel">
            Kru
          </NavLink>
          <DaftarHub bolehPeran={bolehPeran} pathname={pathname} />
        </div>
      </nav>
      {/* Desktop-first area: content crossfades 150ms, never slides. */}
      <main key={pathname} className="kelola-pudar min-w-0 flex-1 bg-surface px-4 py-4 md:px-6">
        <Outlet />
      </main>
      <LembarBawah sisi="kanan" terbuka={menuBuka} tutup={tutupMenu} judul="Menu Kelola" tutupLuar>
        <nav aria-label="Menu Kelola" className="flex flex-col gap-1 pb-4">
          <DaftarHub bolehPeran={bolehPeran} pathname={pathname} onNavigasi={tutupMenu} />
        </nav>
      </LembarBawah>
    </div>
  );
}
