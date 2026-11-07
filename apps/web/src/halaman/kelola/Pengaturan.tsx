import { NavLink, useParams } from 'react-router';
import {
  CalendarBlank,
  CalendarCheck,
  Clock,
  MapPin,
  Receipt,
  ShieldCheck,
  UsersThree,
  Wallet,
  type Icon,
} from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { PenjagaPayroll } from './PenjagaPayroll';
import { Lokasi } from './Lokasi';
import { KalenderKelola } from './KalenderKelola';
import { PengaturanAbsensi } from './pengaturan/PengaturanAbsensi';
import { PengaturanCuti } from './pengaturan/PengaturanCuti';
import { PengaturanGaji } from './pengaturan/PengaturanGaji';
import { PengaturanLemburKlaim } from './pengaturan/PengaturanLemburKlaim';
import { PengaturanFinance } from './pengaturan/PengaturanFinance';
import { PengaturanRekrutmen } from './pengaturan/PengaturanRekrutmen';

export type KunciTopik =
  | 'absensi'
  | 'cuti'
  | 'gaji'
  | 'lembur-klaim'
  | 'finance'
  | 'lokasi'
  | 'libur'
  | 'rekrutmen';

interface TopikItem {
  kunci: KunciTopik;
  label: string;
  Ikon: Icon;
  deskripsi: string;
  perluPayroll?: boolean;
}

export const DAFTAR_TOPIK: TopikItem[] = [
  {
    kunci: 'absensi',
    label: 'Absensi dan jam',
    Ikon: Clock,
    deskripsi: 'Jendela masuk, batas pulang lewat, dan akurasi GPS',
  },
  {
    kunci: 'cuti',
    label: 'Cuti dan izin',
    Ikon: CalendarCheck,
    deskripsi: 'Jatah bulanan, pencairan sisa cuti, dan alur izin',
  },
  {
    kunci: 'gaji',
    label: 'Gaji dan komponen',
    Ikon: Wallet,
    deskripsi: 'Katalog komponen, prorata tanggal, bank, pajak & BPJS',
    perluPayroll: true,
  },
  {
    kunci: 'lembur-klaim',
    label: 'Lembur dan klaim',
    Ikon: Receipt,
    deskripsi: 'Tarif lembur, jabatan eligible, dan plafon klaim',
    perluPayroll: true,
  },
  {
    kunci: 'finance',
    label: 'Akses Finance',
    Ikon: ShieldCheck,
    deskripsi: 'Daftar pemeriksa dan penyetujui draf gaji',
    perluPayroll: true,
  },
  {
    kunci: 'lokasi',
    label: 'Lokasi',
    Ikon: MapPin,
    deskripsi: 'Titik koordinat kedai, venue, dan radius kehadiran',
  },
  {
    kunci: 'libur',
    label: 'Kalender libur',
    Ikon: CalendarBlank,
    deskripsi: 'Hari libur nasional dan hari libur operasional kedai',
  },
  {
    kunci: 'rekrutmen',
    label: 'Rekrutmen',
    Ikon: UsersThree,
    deskripsi: 'Siapa yang menyetujui permintaan tenaga dan draf lowongan',
  },
];

// Unified Settings Screen (Okt 2026 redesign):
// Consolidates attendance, leave accretion/policy, payroll calculation numbers,
// overtime/claim limits, finance verifiers, location pins, and company holidays.
// Sidebar navigation on desktop, horizontal scrollable pills on mobile (390px).
export function Pengaturan() {
  const { topik: topikParam } = useParams<{ topik?: string }>();
  const topikAktif: KunciTopik =
    topikParam && DAFTAR_TOPIK.some((t) => t.kunci === topikParam)
      ? (topikParam as KunciTopik)
      : 'absensi';

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div>
        <h1 className="text-[26px] font-semibold tracking-tight text-ink">
          Pengaturan
        </h1>
        <p className="mt-1 max-w-prose text-sm text-steel">
          Satu pusat kendali aturan kedai dan venue. Klik &ldquo;Ubah&rdquo; pada tiap kartu pertanyaan untuk memperbarui setelan.
        </p>
      </div>

      {/* Main Layout */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8 items-start">
        {/* Navigation */}
        <nav aria-label="Topik pengaturan" className="w-full">
          {/* Mobile Navigation (390px responsive: horizontal scroll, no body scroll) */}
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none lg:hidden w-full max-w-full">
            {DAFTAR_TOPIK.map((t) => {
              const aktif = t.kunci === topikAktif;
              const Ikon = t.Ikon;
              return (
                <NavLink
                  key={t.kunci}
                  to={`/kelola/pengaturan/${t.kunci}`}
                  className={cn(
                    'flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium transition-colors',
                    aktif
                      ? 'bg-brand-yellow font-semibold text-ink shadow-xs'
                      : 'bg-surface text-slate hover:bg-hairline-soft',
                  )}
                >
                  <Ikon size={18} weight={aktif ? 'bold' : 'regular'} aria-hidden />
                  <span>{t.label}</span>
                </NavLink>
              );
            })}
          </div>

          {/* Desktop Navigation (Sidebar Card) */}
          <div className="sticky top-4 hidden rounded-2xl border border-hairline bg-canvas p-3 lg:flex lg:flex-col gap-1">
            <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-stone">
              Topik Pengaturan
            </p>
            {DAFTAR_TOPIK.map((t) => {
              const aktif = t.kunci === topikAktif;
              const Ikon = t.Ikon;
              return (
                <NavLink
                  key={t.kunci}
                  to={`/kelola/pengaturan/${t.kunci}`}
                  className={cn(
                    'flex min-h-[44px] items-center gap-3 rounded-full px-4 py-2 text-[13px] font-medium transition-colors',
                    aktif
                      ? 'bg-brand-yellow font-semibold text-ink shadow-xs'
                      : 'text-slate hover:bg-surface',
                  )}
                >
                  <Ikon size={20} weight={aktif ? 'bold' : 'regular'} aria-hidden />
                  <span className="truncate">{t.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>

        {/* Topic Content Container */}
        <div className="min-w-0 flex-1">
          {topikAktif === 'absensi' && <PengaturanAbsensi />}
          {topikAktif === 'cuti' && <PengaturanCuti />}
          {topikAktif === 'gaji' && (
            <PenjagaPayroll>
              <PengaturanGaji />
            </PenjagaPayroll>
          )}
          {topikAktif === 'lembur-klaim' && (
            <PenjagaPayroll>
              <PengaturanLemburKlaim />
            </PenjagaPayroll>
          )}
          {topikAktif === 'finance' && (
            <PenjagaPayroll>
              <PengaturanFinance />
            </PenjagaPayroll>
          )}
          {topikAktif === 'lokasi' && <Lokasi />}
          {topikAktif === 'libur' && <KalenderKelola />}
          {topikAktif === 'rekrutmen' && <PengaturanRekrutmen />}
        </div>
      </div>
    </div>
  );
}

export default Pengaturan;
