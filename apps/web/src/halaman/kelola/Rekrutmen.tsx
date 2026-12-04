import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { Archive, ClipboardText, Megaphone, Plus, Users } from '@phosphor-icons/react';
import { TabHub } from '../../komponen/TabHub';
import { KebutuhanRekrutmen } from './KebutuhanRekrutmen';
import { LowonganRekrutmen } from './LowonganRekrutmen';
import { LamaranRekrutmen } from './LamaranRekrutmen';
import { DetailLamaran } from './DetailLamaran';
import { ArsipKandidat } from './ArsipKandidat';

const TAB_REKRUTMEN = [
  { ke: '/kelola/rekrutmen/kebutuhan', label: 'Kebutuhan', Ikon: ClipboardText },
  { ke: '/kelola/rekrutmen/lowongan', label: 'Lowongan', Ikon: Megaphone },
  { ke: '/kelola/rekrutmen/lamaran', label: 'Lamaran', Ikon: Users },
  { ke: '/kelola/rekrutmen/arsip', label: 'Arsip', Ikon: Archive },
];

export function DetailLamaranHalaman() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const id = pathname.split('/').at(-1) ?? '';
  const params = new URLSearchParams(search);
  params.delete('buka');
  return (
    <DetailLamaran
      id={id}
      kembali={() =>
        navigate(`/kelola/rekrutmen/lamaran${params.size ? `?${params}` : ''}`)
      }
    />
  );
}

export function Rekrutmen() {
  const { pathname } = useLocation();
  if (pathname === '/kelola/rekrutmen' || pathname === '/kelola/rekrutmen/')
    return <Navigate to="/kelola/rekrutmen/kebutuhan" replace />;
  if (pathname === '/kelola/rekrutmen/pelamar')
    return <Navigate to="/kelola/rekrutmen/lamaran" replace />;
  if (/^\/kelola\/rekrutmen\/lamaran\/[^/]+$/.test(pathname))
    return <DetailLamaranHalaman />;

  const tabLamaran = pathname.endsWith('/lamaran');
  return (
    <div className="flex flex-col gap-4">
      <TabHub label="Bagian rekrutmen" tab={TAB_REKRUTMEN} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="judul-halaman text-ink">
            Rekrutmen
          </h1>
          <p className="mt-1 text-sm text-steel">
            Kelola kebutuhan, lowongan, lamaran, dan arsip kandidat.
          </p>
        </div>
        {tabLamaran ? (
          <Button asChild>
            <Link to="/kelola/rekrutmen/lamaran?tambah=1">
              <Plus aria-hidden size={18} />
              Tambah lamaran
            </Link>
          </Button>
        ) : (
          <Button asChild>
            <Link to="/kelola/rekrutmen/lowongan?buka=1">
              <Plus aria-hidden size={18} />
              Buka lowongan
            </Link>
          </Button>
        )}
      </div>
      {pathname.endsWith('/kebutuhan') && <KebutuhanRekrutmen />}
      {pathname.endsWith('/lowongan') && <LowonganRekrutmen />}
      {tabLamaran && <LamaranRekrutmen />}
      {pathname.endsWith('/arsip') && <ArsipKandidat />}
    </div>
  );
}
