import { Link, useNavigate, type To } from 'react-router';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { navigasiPandangan, type ArahPandangan } from '../lib/gerak';

// Route link with a directional view transition; plain navigation when the
// API is missing, and the browser keeps modifier-clicks (new tab).
export function TautanLayar({
  ke,
  arah = 'kanan',
  className,
  label,
  gaya,
  children,
}: {
  ke: To;
  arah?: ArahPandangan;
  className?: string;
  label?: string;
  gaya?: CSSProperties;
  children: ReactNode;
}) {
  const navigasi = useNavigate();
  const klik = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigasiPandangan(navigasi, ke, arah);
  };
  return (
    <Link to={ke} viewTransition onClick={klik} className={className} aria-label={label} style={gaya}>
      {children}
    </Link>
  );
}
