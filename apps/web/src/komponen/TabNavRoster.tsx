import { Link } from 'react-router';
import { kelasJalurHalaman, kelasTabHalaman } from './ui/tabs';

export type TabRosterId = 'ringkasan' | 'grid' | 'rekap' | 'riwayat' | 'aktivitas' | 'shift';

export interface TabItemRoster {
  id: TabRosterId;
  label: string;
  ke: string;
}

export const DAFTAR_TAB_ROSTER: TabItemRoster[] = [
  { id: 'ringkasan', label: 'Ringkasan', ke: '/kelola/roster?tampilan=ringkasan' },
  { id: 'grid', label: 'Jadwal', ke: '/kelola/roster?tampilan=grid' },
  { id: 'rekap', label: 'Rekap', ke: '/kelola/roster?tampilan=rekap' },
  { id: 'riwayat', label: 'Riwayat', ke: '/kelola/roster?tampilan=riwayat' },
  { id: 'aktivitas', label: 'Aktivitas', ke: '/kelola/roster/aktivitas' },
  { id: 'shift', label: 'Shift', ke: '/kelola/shift' },
];

interface TabNavRosterProps {
  aktifId: TabRosterId;
  onGantiTabRoster?: (id: 'ringkasan' | 'grid' | 'rekap' | 'riwayat') => void;
}

export function TabNavRoster({ aktifId, onGantiTabRoster }: TabNavRosterProps) {
  return (
    <nav aria-label="Navigasi roster" className="max-w-full overflow-x-auto pb-1">
      <div className={kelasJalurHalaman}>
      {onGantiTabRoster ? (
        <>
          <div role="tablist" aria-label="Tampilan roster" className="flex gap-1">
            {DAFTAR_TAB_ROSTER.filter((item) => ['ringkasan', 'grid', 'rekap', 'riwayat'].includes(item.id)).map((item) => {
              const aktif = aktifId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`tab-roster-${item.id}`}
                  aria-controls={`panel-roster-${item.id}`}
                  aria-selected={aktif}
                  tabIndex={aktif ? 0 : -1}
                  onClick={() => onGantiTabRoster(item.id as 'ringkasan' | 'grid' | 'rekap' | 'riwayat')}
                  onKeyDown={(event) => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                    event.preventDefault();
                    const tabs = Array.from(
                      event.currentTarget.closest('[role="tablist"]')?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [],
                    );
                    const index = tabs.indexOf(event.currentTarget);
                    const nextIndex = event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? tabs.length - 1
                        : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
                    const next = tabs[nextIndex];
                    if (next) {
                      next.focus();
                      next.click();
                    }
                  }}
                  className={kelasTabHalaman(aktif)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          {DAFTAR_TAB_ROSTER.filter((item) => item.id === 'aktivitas' || item.id === 'shift').map((item) => (
            <Link key={item.id} to={item.ke} aria-current={aktifId === item.id ? 'page' : undefined} className={kelasTabHalaman(aktifId === item.id)}>
              {item.label}
            </Link>
          ))}
        </>
      ) : DAFTAR_TAB_ROSTER.map((item) => (
        <Link key={item.id} to={item.ke} aria-current={aktifId === item.id ? 'page' : undefined} className={kelasTabHalaman(aktifId === item.id)}>
          {item.label}
        </Link>
      ))}
      </div>
    </nav>
  );
}
