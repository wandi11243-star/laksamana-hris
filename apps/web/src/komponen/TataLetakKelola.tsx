import { NavLink, Outlet } from 'react-router';

// Kelola shell: desktop-first sidebar that collapses to a top bar on phones.
// Antrean, pengajuan and tiket stay fully usable on phones; the rest is
// readable there (brief 16 Okt 2026). PR6a ships the six below; PR6b adds
// rekap, uang-makan, KPI, rekrutmen, saldo, skor, disiplin, penilaian,
// kalender and onboarding.
const MENU = [
  { ke: '/kelola', label: 'Dasbor' },
  { ke: '/kelola/antrean', label: 'Antrean' },
  { ke: '/kelola/pengajuan', label: 'Pengajuan' },
  { ke: '/kelola/tiket', label: 'Tiket' },
  { ke: '/kelola/pengaturan', label: 'Pengaturan' },
  { ke: '/kelola/wajah', label: 'Wajah' },
  { ke: '/kelola/lokasi', label: 'Lokasi' },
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
