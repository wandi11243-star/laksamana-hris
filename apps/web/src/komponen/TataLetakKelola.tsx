import { NavLink, Outlet, useLocation } from 'react-router';
import {
  CalendarBlank,
  ChartBar,
  Coins,
  Compass,
  FileText,
  Fingerprint,
  Gear,
  MapPin,
  SquaresFour,
  Star,
  Table,
  Target,
  Ticket,
  Tray,
  Users,
  Wallet,
  Warning,
} from '@phosphor-icons/react';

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

export function TataLetakKelola() {
  const lokasi = useLocation();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[96rem] flex-col bg-canvas md:flex-row">
      <nav aria-label="Kelola" className="border-b border-hairline bg-canvas md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <div className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible">
          <NavLink to="/" className="baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium text-steel">
            Kru
          </NavLink>
          {MENU.map((m) => (
            <NavLink
              key={m.ke}
              to={m.ke}
              end={m.ke === '/kelola'}
              className={({ isActive }) =>
                `baris-tekan flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium ${
                  isActive ? 'bg-primary text-on-primary' : 'text-steel'
                }`
              }
            >
              <m.Ikon size={20} weight="duotone" aria-hidden />
              {m.label}
            </NavLink>
          ))}
        </div>
      </nav>
      {/* Desktop-first area: content crossfades 150ms, never slides. */}
      <main key={lokasi.pathname} className="kelola-pudar min-w-0 flex-1 bg-surface px-4 py-4 md:px-6">
        <Outlet />
      </main>
    </div>
  );
}
