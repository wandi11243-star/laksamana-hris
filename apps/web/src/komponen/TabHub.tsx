import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { Icon } from '@phosphor-icons/react';
import { kelasJalurHalaman, kelasTabHalaman } from './ui/tabs';

// Tabs between the pages of one hub, as Office draws a grouped menu row: the
// sidebar has one row and every part shows its siblings here.
// `pendek` is a shorter label for phones, so a few tabs fit without sideways scrolling;
// the icons are dropped on phones for the same reason.
// `juga` lists other paths that keep this tab lit, for pages that sit under it without their own tab.
export function TabHub({ label, tab }: { label: string; tab: { ke: string; label: string; akhir?: boolean; juga?: string[]; pendek?: string; Ikon?: Icon }[] }) {
  const { pathname } = useLocation();
  const rel = useRef<HTMLElement>(null);
  // When the tabs are wider than the screen, the open one must not sit half outside it.
  useEffect(() => {
    const aktif = rel.current?.querySelector<HTMLElement>('[aria-current="page"]');
    if (rel.current && aktif) rel.current.scrollLeft = aktif.offsetLeft + aktif.offsetWidth - rel.current.offsetLeft - rel.current.clientWidth + 8;
  }, [pathname]);
  return (
    <nav ref={rel} aria-label={label} className="max-w-full overflow-x-auto pb-1">
      <div className={`${kelasJalurHalaman} max-[380px]:gap-0.5!`}>
        {tab.map((t) => (
          <NavLink key={t.ke} to={t.ke} end={t.akhir} aria-label={t.pendek ? t.label : undefined} className={({ isActive }) => `${kelasTabHalaman(isActive || (t.juga ?? []).some((p) => pathname.startsWith(p)))}${t.pendek ? ' max-sm:gap-1.5 max-sm:px-2 max-sm:text-[13px] max-[380px]:px-1! max-[380px]:text-[12px]!' : ''}`}>
            {t.Ikon && <t.Ikon size={16} aria-hidden className="max-sm:hidden" />}
            {t.pendek ? (
              <>
                <span aria-hidden className="sm:hidden">{t.pendek}</span>
                <span aria-hidden className="hidden sm:inline">{t.label}</span>
              </>
            ) : (
              t.label
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
