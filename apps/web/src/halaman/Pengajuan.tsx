import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { ArrowsLeftRight, CalendarBlank, ClockCounterClockwise, FirstAid, Suitcase, CaretRight, TreePalm } from '@phosphor-icons/react';
import { type JenisPengajuan } from '@laksamana/api';
import { StripSaldo } from '../komponen/StripSaldo';
import { FormIzinCuti } from './pengajuan/FormIzinCuti';
import { FormUbahShift } from './pengajuan/FormUbahShift';
import { FormKoreksi } from './pengajuan/FormKoreksi';
import { DaftarPengajuan } from './pengajuan/DaftarPengajuan';
import { LembarTerkirim } from './pengajuan/Terkirim';

type JenisForm = JenisPengajuan | 'UBAH_SHIFT' | 'KOREKSI_ABSEN';
const JENIS: { kunci: JenisForm; route: string; label: string; keterangan: string; Ikon: typeof Suitcase; warna: string }[] = [
  { kunci: 'IZIN', route: 'izin', label: 'Izin tidak masuk', keterangan: 'Sertakan foto bukti.', Ikon: FirstAid, warna: 'bg-sky-light text-blue-pressed' },
  { kunci: 'CUTI', route: 'cuti', label: 'Cuti', keterangan: 'Pakai jatah cuti tahunan.', Ikon: TreePalm, warna: 'bg-mint-light text-success-accent' },
  { kunci: 'PH', route: 'ph', label: 'Libur pengganti / PH', keterangan: 'Gunakan saldo PH.', Ikon: CalendarBlank, warna: 'bg-lilac-light text-blue-pressed' },
  {
    kunci: 'UBAH_SHIFT', route: 'ubah-shift', label: 'Ubah shift',
    keterangan: 'Minta ganti jadwal.', Ikon: ArrowsLeftRight, warna: 'bg-coral-light text-coral-dark',
  },
  {
    kunci: 'KOREKSI_ABSEN', route: 'koreksi', label: 'Koreksi absen',
    keterangan: 'Betulkan jam absen.', Ikon: ClockCounterClockwise, warna: 'bg-teal-light text-moss-dark',
  },
];

function GulirKeAtas() {
  const lokasi = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [lokasi.pathname, lokasi.search]);
  return null;
}

function BerandaPengajuan() {
  const lokasi = useLocation();
  const jenisLama = new URLSearchParams(lokasi.search).get('jenis');
  const ruteLama: Record<string, string> = { IZIN: 'izin', CUTI: 'cuti', PH: 'ph', UBAH_SHIFT: 'ubah-shift', KOREKSI_ABSEN: 'koreksi' };
  if (jenisLama && ruteLama[jenisLama]) return <Navigate to={`/pengajuan/${ruteLama[jenisLama]}`} replace />;
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">Mau mengajukan apa?</h1>
        <p className="mt-1 text-steel">Pilih jenis pengajuan.</p>
      </header>
      <StripSaldo />
      <section aria-label="Pilih jenis pengajuan">
        {/*
          Two-column thumb grid on phones, widening on larger screens. Each
          cell stacks a full-round icon (same as Beranda) over a short label
          and its requirement note; the chevron stays as a corner affordance.
        */}
        <div role="group" aria-label="Jenis pengajuan" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {JENIS.map(({ route, label, keterangan, Ikon, warna, kunci }) => (
            <Link key={kunci} to={`/pengajuan/${route}`} aria-label={kunci === 'PH' ? 'Libur pengganti' : label}
              className="relative flex min-h-11 flex-col gap-2 rounded-2xl border border-hairline bg-canvas p-3 text-left">
              <span className={`grid size-12 place-items-center rounded-full ${warna}`}><Ikon size={24} weight="duotone" aria-hidden /></span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{label}</span>
                <span className="mt-0.5 block text-xs text-steel">{keterangan}</span>
              </span>
              <CaretRight size={16} className="absolute top-3 right-3 text-steel" aria-hidden />
            </Link>
          ))}
        </div>
      </section>
      <DaftarPengajuan />
      <LembarTerkirim />
    </div>
  );
}

function FormRute({ jenis }: { jenis: JenisForm }) {
  if (jenis === 'UBAH_SHIFT') return <FormUbahShift />;
  if (jenis === 'KOREKSI_ABSEN') return <FormKoreksi />;
  return <FormIzinCuti jenis={jenis} />;
}

export function Pengajuan() {
  return (
    <>
      <GulirKeAtas />
      <Routes>
        <Route index element={<BerandaPengajuan />} />
        <Route path="saya" element={<DaftarPengajuan awalSemua />} />
        <Route path="izin" element={<FormRute jenis="IZIN" />} />
        <Route path="cuti" element={<FormRute jenis="CUTI" />} />
        <Route path="ph" element={<FormRute jenis="PH" />} />
        <Route path="ubah-shift" element={<FormRute jenis="UBAH_SHIFT" />} />
        <Route path="koreksi" element={<FormRute jenis="KOREKSI_ABSEN" />} />
        <Route path="*" element={<Navigate to="/pengajuan" replace />} />
      </Routes>
    </>
  );
}
