import { NavLink, Outlet, useLocation } from 'react-router';
import {
  Briefcase,
  Buildings,
  CalendarBlank,
  CalendarCheck,
  ChartBar,
  Coins,
  Compass,
  FileText,
  Fingerprint,
  Gear,
  IdentificationCard,
  MapPin,
  SquaresFour,
  Star,
  Table,
  Target,
  Ticket,
  Timer,
  Tray,
  TreeStructure,
  Users,
  Wallet,
  Warning,
} from '@phosphor-icons/react';
import type { TodayResponse } from '@laksamana/api';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';

// Kelola shell: desktop-first sidebar that collapses to a top bar on phones.
// Antrean, pengajuan and tiket stay fully usable on phones; the rest is
// readable there (brief 16 Okt 2026).
const MENU = [
  { ke: '/kelola', label: 'Dasbor', Ikon: SquaresFour },
  { ke: '/kelola/antrean', label: 'Antrean', Ikon: Tray },
  { ke: '/kelola/pengajuan', label: 'Pengajuan', Ikon: FileText },
  { ke: '/kelola/tiket', label: 'Tiket', Ikon: Ticket },
  { ke: '/kelola/pengaturan', label: 'Pengaturan', Ikon: Gear },
  { ke: '/kelola/wajah', label: 'Wajah', Ikon: Fingerprint },
  { ke: '/kelola/lokasi', label: 'Lokasi', Ikon: MapPin },
  { ke: '/kelola/disiplin', label: 'Disiplin', Ikon: Warning },
  { ke: '/kelola/kalender', label: 'Kalender', Ikon: CalendarBlank },
  { ke: '/kelola/kpi', label: 'KPI', Ikon: Target },
  { ke: '/kelola/onboarding', label: 'Onboarding', Ikon: Compass },
  { ke: '/kelola/penilaian', label: 'Penilaian', Ikon: Star },
  { ke: '/kelola/rekap', label: 'Rekap', Ikon: Table },
  { ke: '/kelola/rekrutmen', label: 'Rekrutmen', Ikon: Users },
  { ke: '/kelola/saldo', label: 'Saldo', Ikon: Wallet },
  { ke: '/kelola/skor', label: 'Skor', Ikon: ChartBar },
  { ke: '/kelola/uang-makan', label: 'Uang makan', Ikon: Coins },
];

// ADR-0012 groups: Organisasi (E) and Jadwal (J). Icons name the record
// each screen manages (card, tree, buildings, briefcase, roster grid,
// shift clock), reusing the existing pill-row pattern so the groups read
// as part of the shell, not a new language.
const MENU_ORGANISASI = [
  { ke: '/kelola/karyawan', label: 'Karyawan', Ikon: IdentificationCard },
  { ke: '/kelola/struktur', label: 'Struktur', Ikon: TreeStructure },
  { ke: '/kelola/divisi', label: 'Divisi', Ikon: Buildings },
  { ke: '/kelola/jabatan', label: 'Jabatan', Ikon: Briefcase },
];

const MENU_JADWAL = [
  { ke: '/kelola/roster', label: 'Roster', Ikon: CalendarCheck },
  { ke: '/kelola/shift', label: 'Shift', Ikon: Timer },
];

function BarisMenu({ ke, label, Ikon, akhir }: { ke: string; label: string; Ikon: typeof SquaresFour; akhir?: boolean }) {
  return (
    <NavLink
      key={ke}
      to={ke}
      end={akhir}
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

export function TataLetakKelola() {
  const lokasi = useLocation();
  // Same role source as the Beranda Kelola button: lingkup from me/today.
  // HR ('semua') and Kepala Divisi ('divisi') see the Organisasi and Jadwal
  // groups; crew ('sendiri') never does. The ['today'] key reuses Beranda's
  // cache, so this adds no request in the normal flow. Fail-closed: while
  // the scope is unknown the groups stay hidden.
  const today = useQueryAman(['today'], () => klien.get<TodayResponse>('/hris/me/today'));
  const bolehOrganisasi = today.data?.lingkup !== undefined && today.data.lingkup !== 'sendiri';
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[96rem] flex-col bg-canvas md:flex-row">
      <nav aria-label="Kelola" className="border-b border-hairline bg-canvas md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible">
          <NavLink to="/" className="baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-steel">
            Kru
          </NavLink>
          {MENU.map((m) => (
            <BarisMenu key={m.ke} ke={m.ke} label={m.label} Ikon={m.Ikon} akhir={m.ke === '/kelola'} />
          ))}
          {bolehOrganisasi && (
            <>
              <p className="shrink-0 px-3 pb-0.5 pt-3 text-xs font-medium text-steel">Organisasi</p>
              {MENU_ORGANISASI.map((m) => (
                <BarisMenu key={m.ke} ke={m.ke} label={m.label} Ikon={m.Ikon} />
              ))}
              <p className="shrink-0 px-3 pb-0.5 pt-3 text-xs font-medium text-steel">Jadwal</p>
              {MENU_JADWAL.map((m) => (
                <BarisMenu key={m.ke} ke={m.ke} label={m.label} Ikon={m.Ikon} />
              ))}
            </>
          )}
        </div>
      </nav>
      {/* Desktop-first area: content crossfades 150ms, never slides. */}
      <main key={lokasi.pathname} className="kelola-pudar min-w-0 flex-1 bg-surface px-4 py-4 md:px-6">
        <Outlet />
      </main>
    </div>
  );
}
