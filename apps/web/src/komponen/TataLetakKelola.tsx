import { NavLink, Outlet } from 'react-router';

// Kelola shell: desktop-first sidebar that collapses to a top bar on phones.
// Antrean, pengajuan and tiket stay fully usable on phones; the rest is
// readable there (brief 16 Okt 2026). PR3 ships only Dasbor; PR6 adds the
// other entries next to it.
const MENU = [{ ke: '/kelola', label: 'Dasbor' }];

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
