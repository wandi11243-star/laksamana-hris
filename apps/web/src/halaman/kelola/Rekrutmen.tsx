import { Link, Navigate, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { ChartBar, ClipboardText, Plus, Tray, Users } from '@phosphor-icons/react';
import { TabHub } from '../../komponen/TabHub';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { KebutuhanRekrutmen } from './KebutuhanRekrutmen';
import { LowonganRekrutmen } from './LowonganRekrutmen';
import { LamaranRekrutmen } from './LamaranRekrutmen';
import { DetailLamaran } from './DetailLamaran';
import { HalamanAnalisaCv } from './HalamanAnalisaCv';
import { AnalisaBot } from './AnalisaBot';
import { DasborRekrutmenHalaman } from './DasborRekrutmen';

// Paths keep their old names so saved links and the guide still land. Lowongan
// sits under Pengajuan Tim; Arsip is now the applicant list with an archive filter.
const TAB_REKRUTMEN = [
  { ke: '/kelola/rekrutmen/dasbor', label: 'Dashboard', pendek: 'Dashboard', Ikon: ChartBar },
  {
    ke: '/kelola/rekrutmen/kebutuhan',
    label: 'Pengajuan Tim',
    pendek: 'Pengajuan',
    juga: ['/kelola/rekrutmen/lowongan'],
    Ikon: ClipboardText,
  },
  { ke: '/kelola/rekrutmen/arsip', label: 'Daftar Calon Karyawan', pendek: 'Calon Karyawan', Ikon: Tray },
  { ke: '/kelola/rekrutmen/lamaran', label: 'Pipeline Kandidat', pendek: 'Pipeline', Ikon: Users },
];

const BAGIAN_PENGAJUAN = [
  { ke: '/kelola/rekrutmen/kebutuhan', label: 'Permintaan' },
  { ke: '/kelola/rekrutmen/lowongan', label: 'Lowongan' },
];

const JUDUL_BAGIAN: Record<string, { judul: string; ringkas: string }> = {
  dasbor: {
    judul: 'Dashboard Rekrutmen',
    ringkas: 'Kebutuhan yang sedang dicari, kandidat dalam proses, dan yang perlu ditindak.',
  },
  kebutuhan: {
    judul: 'Pengajuan Tim',
    ringkas: 'Dari permintaan tenaga kepala divisi sampai lowongan terbit.',
  },
  lowongan: {
    judul: 'Pengajuan Tim',
    ringkas: 'Dari permintaan tenaga kepala divisi sampai lowongan terbit.',
  },
  lamaran: {
    judul: 'Pipeline Kandidat',
    ringkas: 'Pantau calon yang dipilih HR untuk proses seleksi.',
  },
  arsip: {
    judul: 'Daftar Calon Karyawan',
    ringkas: 'Lihat hasil analisa CV, lalu masukkan calon yang ingin dilanjutkan ke Pipeline.',
  },
};

export function DetailLamaranHalaman() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const id = pathname.split('/').at(-1) ?? '';
  const params = new URLSearchParams(search);
  const dariCalon = params.get('dari') === 'calon';
  params.delete('dari');
  params.delete('buka');
  return (
    <DetailLamaran
      id={id}
      kembali={() =>
        navigate(dariCalon ? '/kelola/rekrutmen/arsip' : `/kelola/rekrutmen/lamaran${params.size ? `?${params}` : ''}`)
      }
    />
  );
}

export function Rekrutmen() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  if (pathname === '/kelola/rekrutmen' || pathname === '/kelola/rekrutmen/')
    return <Navigate to="/kelola/rekrutmen/dasbor" replace />;
  if (pathname === '/kelola/rekrutmen/pelamar')
    return <Navigate to="/kelola/rekrutmen/lamaran" replace />;
  if (pathname.endsWith('/scan-cv') || (pathname.endsWith('/analisa-cv') && params.get('tampil') === 'unggah'))
    return <Navigate to="/kelola/rekrutmen/arsip?tambah=unggah" replace />;
  if (pathname.endsWith('/analisa-cv'))
    return <Navigate to={`/kelola/rekrutmen/arsip${params.size ? `?${params}` : ''}`} replace />;
  if (/^\/kelola\/rekrutmen\/lamaran\/[^/]+$/.test(pathname))
    return <DetailLamaranHalaman />;

  // For the bot account, which opens it by address; the server refuses everyone else.
  if (pathname.endsWith('/bot')) return <AnalisaBot />;

  const tabLamaran = pathname.endsWith('/lamaran');
  const bagian = JUDUL_BAGIAN[pathname.split('/').at(-1) ?? ''];
  const bagianPengajuan = pathname.endsWith('/kebutuhan') || pathname.endsWith('/lowongan');
  return (
    <div className="flex flex-col gap-4">
      <TabHub label="Bagian rekrutmen" tab={TAB_REKRUTMEN} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="judul-halaman text-ink">
            {bagian?.judul ?? 'Rekrutmen'}
          </h1>
          <p className="mt-1 text-sm text-steel">
            {bagian?.ringkas ?? 'Kelola pengajuan, calon karyawan, dan proses seleksi.'}
          </p>
        </div>
        {bagianPengajuan && (
          <Button asChild>
            <Link to="/kelola/rekrutmen/lowongan?buka=1">
              <Plus aria-hidden size={18} />
              Buka lowongan
            </Link>
          </Button>
        )}
      </div>
      {bagianPengajuan && (
        <nav aria-label="Bagian pengajuan tim" className={kelasRel}>
          {BAGIAN_PENGAJUAN.map((b) => (
            <NavLink
              key={b.ke}
              to={b.ke}
              className={({ isActive }) => kelasSegmen(isActive)}
            >
              {b.label}
            </NavLink>
          ))}
        </nav>
      )}
      {pathname.endsWith('/dasbor') && <DasborRekrutmenHalaman />}
      {pathname.endsWith('/kebutuhan') && <KebutuhanRekrutmen />}
      {pathname.endsWith('/lowongan') && <LowonganRekrutmen />}
      {tabLamaran && <LamaranRekrutmen />}
      {pathname.endsWith('/arsip') && <HalamanAnalisaCv />}
    </div>
  );
}
