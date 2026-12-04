import { NavLink } from 'react-router';
import type { Icon } from '@phosphor-icons/react';
import { kelasJalurHalaman, kelasTabHalaman } from './ui/tabs';

// Tabs between the pages of one hub, as Office draws a grouped menu row: the
// sidebar has one row and every part shows its siblings here.
export function TabHub({ label, tab }: { label: string; tab: { ke: string; label: string; akhir?: boolean; Ikon?: Icon }[] }) {
  return (
    <nav aria-label={label} className="max-w-full overflow-x-auto pb-1">
      <div className={kelasJalurHalaman}>
        {tab.map((t) => (
          <NavLink key={t.ke} to={t.ke} end={t.akhir} className={({ isActive }) => kelasTabHalaman(isActive)}>
            {t.Ikon && <t.Ikon size={16} aria-hidden />}
            {t.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
