import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { ArrowsLeftRight, CalendarBlank, ClockCounterClockwise, FirstAid, Suitcase, CaretRight, TreePalm, LockSimple } from '@phosphor-icons/react';
import { type JenisPengajuan, type ProfilResponse } from '@laksamana/api';
import { StripSaldo, useSaldo } from '../komponen/StripSaldo';
import { klien } from '../lib/api';
import { useQueryAman } from '../lib/query-aman';
import { FormIzinCuti } from './pengajuan/FormIzinCuti';
import { FormUbahShift } from './pengajuan/FormUbahShift';
import { FormKoreksi } from './pengajuan/FormKoreksi';
import { DaftarPengajuan } from './pengajuan/DaftarPengajuan';
import { LembarTerkirim } from './pengajuan/Terkirim';

type JenisForm = JenisPengajuan | 'UBAH_SHIFT' | 'KOREKSI_ABSEN';
type Jenis = {
  kunci: JenisForm; route: string; label: string; keterangan: string; Ikon: typeof Suitcase; warna: string;
  // What the request consumes or needs, shown as the black pill on absence tiles.
  kebutuhan: string;
};
// Absence types draw on a balance or proof; the repair types change one
// workday. The two groups get different tile shapes for that reason.
const TIDAK_MASUK: Jenis[] = [
  { kunci: 'IZIN', route: 'izin', label: 'Izin tidak masuk', keterangan: 'Sertakan foto bukti.', kebutuhan: 'Foto bukti', Ikon: FirstAid, warna: 'bg-sky-light text-blue-pressed' },
  { kunci: 'CUTI', route: 'cuti', label: 'Cuti', keterangan: 'Pakai jatah cuti tahunan.', kebutuhan: 'Saldo cuti', Ikon: TreePalm, warna: 'bg-mint-light text-success-accent' },
  { kunci: 'PH', route: 'ph', label: 'Libur pengganti', keterangan: 'Gunakan saldo PH.', kebutuhan: 'Saldo PH', Ikon: CalendarBlank, warna: 'bg-lilac-light text-blue-pressed' },
];
const PERBAIKI: Jenis[] = [
  { kunci: 'UBAH_SHIFT', route: 'ubah-shift', label: 'Ubah shift', keterangan: 'Minta ganti jadwal.', kebutuhan: '', Ikon: ArrowsLeftRight, warna: 'bg-coral-light text-coral-dark' },
  { kunci: 'KOREKSI_ABSEN', route: 'koreksi', label: 'Koreksi absen', keterangan: 'Betulkan jam absen.', kebutuhan: '', Ikon: ClockCounterClockwise, warna: 'bg-teal-light text-moss-dark' },
];

const tekan = 'transition-transform duration-[var(--gerak-cepat)] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100';

// Vertical tile: tinted icon block on top (the sticky-note motif), label,
// then the requirement pill. `terkunci` mirrors the form's own probation
// rule; the tile stays a working link because the form explains the rule.
function UbinJenis({ jenis, terkunci }: { jenis: Jenis; terkunci: boolean }) {
  const { kunci, route, label, kebutuhan, Ikon, warna } = jenis;
  const idCatatan = `catatan-${route}`;
  return (
    <Link to={`/pengajuan/${route}`} aria-label={kunci === 'PH' ? 'Libur pengganti' : label}
      aria-describedby={terkunci ? idCatatan : undefined}
      className={`flex min-h-11 flex-col gap-2 rounded-2xl bg-canvas p-2 pb-3 text-center text-ink no-underline ${tekan}`}>
      <span className={`relative grid h-20 place-items-center rounded-xl ${terkunci ? 'bg-steel-light text-stone' : warna}`}>
        <Ikon size={40} weight="duotone" aria-hidden />
        {terkunci && <LockSimple size={18} weight="fill" className="absolute top-2 right-2 text-slate" aria-hidden />}
      </span>
      <span className="text-sm leading-tight font-semibold text-ink">{label}</span>
      {terkunci
        ? <span id={idCatatan} className="text-xs leading-tight text-slate">Bertambah setelah lulus probation</span>
        : <span className="mx-auto mt-auto rounded-full bg-primary px-3 py-1 text-xs font-medium text-on-primary">{kebutuhan}</span>}
    </Link>
  );
}

function BarisJenis({ jenis }: { jenis: Jenis }) {
  const { route, label, keterangan, Ikon, warna } = jenis;
  return (
    <Link to={`/pengajuan/${route}`} aria-label={label}
      className={`flex min-h-18 items-center gap-3 rounded-2xl bg-canvas p-2 pr-4 text-ink no-underline ${tekan}`}>
      <span className={`grid size-14 shrink-0 place-items-center rounded-xl ${warna}`}><Ikon size={28} weight="duotone" aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{label}</span>
        <span className="mt-0.5 block text-sm text-slate">{keterangan}</span>
      </span>
      <CaretRight size={20} className="shrink-0 text-steel" aria-hidden />
    </Link>
  );
}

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
  return <IsiBeranda />;
}

function IsiBeranda() {
  const saldo = useSaldo();
  const profil = useQueryAman(['profil'], () => klien.get<ProfilResponse>('/hris/me/profile'));
  // Same rule as FormIzinCuti: no cuti balance accrues during probation.
  const cutiTerkunci = saldo.data?.CUTI.saldo === 0
    && profil.data?.status_kerja?.toUpperCase() === 'PROBATION';
  return (
    <div className="flex flex-col gap-6">
      {/* Full-bleed yellow header: the one brand-colour moment on this screen. */}
      <header className="-mx-4 -mt-4 flex flex-col gap-4 rounded-b-[32px] bg-brand-yellow px-4 pt-6 pb-6">
        <div>
          <h1 className="text-[32px] leading-tight font-semibold tracking-tight text-ink">Mau mengajukan apa?</h1>
          <p className="mt-1 text-sm text-ink">Pilih jenis, saldo terpotong setelah disetujui.</p>
        </div>
        <StripSaldo varian="hero" />
      </header>
      <section aria-labelledby="judul-tidak-masuk" className="flex flex-col gap-3">
        <h2 id="judul-tidak-masuk" className="text-xl font-semibold tracking-tight text-ink">Tidak masuk kerja</h2>
        <div role="group" aria-label="Jenis pengajuan tidak masuk" className="grid grid-cols-3 gap-2">
          {TIDAK_MASUK.map((j) => <UbinJenis key={j.kunci} jenis={j} terkunci={j.kunci === 'CUTI' && cutiTerkunci} />)}
        </div>
      </section>
      <section aria-labelledby="judul-perbaiki" className="flex flex-col gap-3">
        <h2 id="judul-perbaiki" className="text-xl font-semibold tracking-tight text-ink">Perbaiki jadwal &amp; absen</h2>
        <div role="group" aria-label="Jenis pengajuan perbaikan" className="flex flex-col gap-2">
          {PERBAIKI.map((j) => <BarisJenis key={j.kunci} jenis={j} />)}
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
