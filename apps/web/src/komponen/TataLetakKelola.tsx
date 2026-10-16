import { NavLink, Outlet } from 'react-router';

// Kelola shell: desktop-first sidebar that collapses to a top bar on phones.
// Antrean, pengajuan and tiket stay fully usable on phones; the rest is
// readable there (brief 16 Okt 2026).
const MENU = [
  { ke: '/kelola', label: 'Dasbor' },
  { ke: '/kelola/antrean', label: 'Antrean' },
  { ke: '/kelola/pengajuan', label: 'Pengajuan' },
  { ke: '/kelola/tiket', label: 'Tiket' },
  { ke: '/kelola/pengaturan', label: 'Pengaturan' },
  { ke: '/kelola/wajah', label: 'Wajah' },
  { ke: '/kelola/lokasi', label: 'Lokasi' },
  { ke: '/kelola/disiplin', label: 'Disiplin' },
  { ke: '/kelola/kalender', label: 'Kalender' },
  { ke: '/kelola/kpi', label: 'KPI' },
  { ke: '/kelola/onboarding', label: 'Onboarding' },
  { ke: '/kelola/penilaian', label: 'Penilaian' },
  { ke: '/kelola/rekap', label: 'Rekap' },
  { ke: '/kelola/rekrutmen', label: 'Rekrutmen' },
  { ke: '/kelola/saldo', label: 'Saldo' },
  { ke: '/kelola/skor', label: 'Skor' },
  { ke: '/kelola/uang-makan', label: 'Uang makan' },
];

export function TataLetakKelola() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col bg-latar md:flex-row">
      <nav aria-label="Kelola" className="border-b border-garis bg-white md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex gap-1 overflow-x-auto px-2 py-2 md:flex-col md:overflow-visible">
          <NavLink to="/" className="grid min-h-11 shrink-0 place-items-center rounded px-3 text-sm font-medium text-bisik">
            Kru
          </NavLink>
          {MENU.map((m) => (
            <NavLink
              key={m.ke}
              to={m.ke}
              end={m.ke === '/kelola'}
              className={({ isActive }) =>
                `grid min-h-11 shrink-0 place-items-center rounded px-3 text-sm font-medium md:place-items-stretch md:text-left ${
                  isActive ? 'bg-emas text-white' : 'text-bisik'
                }`
              }
            >
              {m.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <main className="flex-1 px-4 py-4">
        <Outlet />
      </main>
    </div>
  );
}
