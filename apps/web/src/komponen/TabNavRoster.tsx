import { Link } from 'react-router';
import { cn } from '@/lib/utils';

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
  const kelasPil = (aktif: boolean) =>
    cn(
      'inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap',
      aktif
        ? 'border-primary bg-primary text-on-primary'
        : 'border-hairline bg-canvas text-steel hover:bg-surface hover:text-ink',
    );

  return (
    <nav aria-label="Navigasi roster" role="tablist" className="flex max-w-full gap-1 overflow-x-auto pb-1">
      {DAFTAR_TAB_ROSTER.map((item) => {
        const aktif = aktifId === item.id;

        // If on Roster page and tab is one of internal views, use button for instant in-memory switch
        if (onGantiTabRoster && (item.id === 'ringkasan' || item.id === 'grid' || item.id === 'rekap' || item.id === 'riwayat')) {
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => onGantiTabRoster(item.id as 'ringkasan' | 'grid' | 'rekap' | 'riwayat')}
              aria-current={aktif ? 'page' : undefined}
              className={kelasPil(aktif)}
            >
              {item.label}
            </button>
          );
        }

        // Otherwise use Link / NavLink
        return (
          <Link
            key={item.id}
            to={item.ke}
            role="tab"
            aria-selected={aktif}
            aria-current={aktif ? 'page' : undefined}
            className={kelasPil(aktif)}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
