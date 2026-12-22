import { Link, Navigate, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/komponen/ui/button';
import { ChartBar, ClipboardText, FileMagnifyingGlass, Plus, Tray, Users } from '@phosphor-icons/react';
import { TabHub } from '../../komponen/TabHub';
import { kelasRel, kelasSegmen } from '@/komponen/ui/tabs';
import { KebutuhanRekrutmen } from './KebutuhanRekrutmen';
import { LowonganRekrutmen } from './LowonganRekrutmen';
import { LamaranRekrutmen } from './LamaranRekrutmen';
import { DetailLamaran } from './DetailLamaran';
import { ArsipKandidat } from './ArsipKandidat';
import { BufferKaryawan } from './BufferKaryawan';
import { ScanCv } from './ScanCv';
import { DasborRekrutmenHalaman } from './DasborRekrutmen';

// Paths keep their old names so saved links and the guide still land. Lowongan
// sits under Pengajuan Tim as a second switch; Arsip is the Buffer Karyawan page.
const TAB_REKRUTMEN = [
  { ke: '/kelola/rekrutmen/dasbor', label: 'Dashboard', pendek: 'Dashboard', Ikon: ChartBar },
  {
    ke: '/kelola/rekrutmen/kebutuhan',
    label: 'Pengajuan Tim',
    pendek: 'Pengajuan',
    juga: ['/kelola/rekrutmen/lowongan'],
    Ikon: ClipboardText,
  },
  { ke: '/kelola/rekrutmen/lamaran', label: 'Pipeline Kandidat', pendek: 'Pipeline', Ikon: Users },
  { ke: '/kelola/rekrutmen/arsip', label: 'Buffer Karyawan', pendek: 'Buffer', Ikon: Tray },
  { ke: '/kelola/rekrutmen/scan-cv', label: 'Input & Scan CV', pendek: 'Scan CV', Ikon: FileMagnifyingGlass },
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
    ringkas: 'Pantau kandidat di tiap tahap seleksi, dari lamaran masuk sampai diterima.',
  },
  arsip: {
    judul: 'Buffer Karyawan',
    ringkas: 'Kandidat yang tersimpan dan layak dipanggil saat ada kebutuhan baru.',
  },
  'scan-cv': {
    judul: 'Input & Scan CV',
    ringkas: 'Pilih dulu CV ini untuk kebutuhan apa, lalu unggah. Nama, kontak, dan kriteria terisi otomatis.',
  },
};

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
  const [params, setParams] = useSearchParams();
  if (pathname === '/kelola/rekrutmen' || pathname === '/kelola/rekrutmen/')
    return <Navigate to="/kelola/rekrutmen/dasbor" replace />;
  if (pathname === '/kelola/rekrutmen/pelamar')
    return <Navigate to="/kelola/rekrutmen/lamaran" replace />;
  if (/^\/kelola\/rekrutmen\/lamaran\/[^/]+$/.test(pathname))
    return <DetailLamaranHalaman />;

  const tabLamaran = pathname.endsWith('/lamaran');
  const bagian = JUDUL_BAGIAN[pathname.split('/').at(-1) ?? ''];
  const semuaKandidat = params.get('tampil') === 'semua';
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
            {bagian?.ringkas ?? 'Kelola pengajuan, kandidat, dan buffer karyawan.'}
          </p>
        </div>
        {pathname.endsWith('/dasbor') ? null : pathname.endsWith('/scan-cv') ? (
          <Button asChild variant="outline">
            <Link to="/kelola/rekrutmen/lamaran?tambah=1">
              <Plus aria-hidden size={18} />
              Isi manual
            </Link>
          </Button>
        ) : tabLamaran ? (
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
      {pathname.endsWith('/scan-cv') && <ScanCv />}
      {pathname.endsWith('/arsip') && (
        <>
          <div role="group" aria-label="Tampilan buffer" className={kelasRel}>
            <button
              type="button"
              aria-pressed={!semuaKandidat}
              onClick={() => setParams({})}
              className={kelasSegmen(!semuaKandidat)}
            >
              Siap dipanggil
            </button>
            <button
              type="button"
              aria-pressed={semuaKandidat}
              onClick={() => setParams({ tampil: 'semua' })}
              className={kelasSegmen(semuaKandidat)}
            >
              Semua kandidat
            </button>
          </div>
          {semuaKandidat ? <ArsipKandidat /> : <BufferKaryawan />}
        </>
      )}
    </div>
  );
}
