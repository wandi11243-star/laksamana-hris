import { Link, Navigate, useLocation } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { Plus } from '@phosphor-icons/react';
import { TabHub } from '../../komponen/TabHub';
import { KebutuhanRekrutmen } from './KebutuhanRekrutmen';
import { LowonganRekrutmen } from './LowonganRekrutmen';
import { PelamarRekrutmen } from './PelamarRekrutmen';

const TAB_REKRUTMEN = [
  { ke: '/kelola/rekrutmen/kebutuhan', label: 'Kebutuhan' },
  { ke: '/kelola/rekrutmen/lowongan', label: 'Lowongan' },
  { ke: '/kelola/rekrutmen/pelamar', label: 'Pelamar' },
];

export function Rekrutmen() {
  const { pathname } = useLocation();
  if (pathname === '/kelola/rekrutmen' || pathname === '/kelola/rekrutmen/') return <Navigate to="/kelola/rekrutmen/kebutuhan" replace />;

  return <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-2xl font-semibold tracking-tight text-ink">Rekrutmen</h1><p className="mt-1 text-sm text-steel">Periksa kebutuhan, siapkan draf, lalu terbitkan lowongan.</p></div><Button asChild><Link to="/kelola/rekrutmen/lowongan?buka=1"><Plus aria-hidden size={18} />Buka lowongan</Link></Button>
    </div>
    <TabHub label="Bagian rekrutmen" tab={TAB_REKRUTMEN} />
    {pathname.endsWith('/kebutuhan') && <KebutuhanRekrutmen />}
    {pathname.endsWith('/lowongan') && <LowonganRekrutmen />}
    {pathname.endsWith('/pelamar') && <PelamarRekrutmen />}
  </div>;
}
