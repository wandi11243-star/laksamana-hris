import type { Icon } from '@phosphor-icons/react';
import {
  Buildings,
  CalendarBlank,
  CalendarCheck,
  ChartBar,
  Clock,
  Coins,
  Compass,
  FileText,
  Gear,
  House,
  IdentificationCard,
  ListChecks,
  MapPin,
  Play,
  Receipt,
  SlidersHorizontal,
  Star,
  Table,
  Target,
  Ticket,
  Tray,
  Users,
  Wallet,
  Warning,
} from '@phosphor-icons/react';

export type MenuItem = {
  ke: string;
  label: string;
  Ikon: Icon;
  /** Aktif hanya pada rute persis (Beranda). */
  akhir?: boolean;
  /** Hanya tampil bila lingkup bukan kru-sendiri (master org & roster). */
  perluPeran?: boolean;
  /** Rute yang juga terbuka untuk pengguna Finance-saja. */
  finance?: boolean;
  /** Rute lain yang termasuk item ini (tab satu layar), untuk status aktif. */
  juga?: string[];
  /** Lencana jumlah: diisi TataLetakKelola untuk Kotak keputusan. */
  lencana?: 'keputusan';
};

export type GrupMenu = {
  id: string;
  judul: string;
  item: MenuItem[];
  /** Grup jarang dipakai: tertutup sampai dibuka atau berisi rute aktif. */
  lipat?: boolean;
};

// Satu sumber kebenaran navigasi Kelola (desain ulang Okt 2026, mockup
// Codex 01–05): HR mulai dari keputusan yang menunggu, lalu tugas rutin;
// fitur jarang dipakai ada di "Lainnya". Tidak ada fungsi lama yang hilang:
// Antrean, Pengajuan, Koreksi absen, Perubahan profil dan ubah shift HR
// pindah ke Kotak keputusan; Struktur/Divisi/Jabatan jadi satu halaman Organisasi;
// Shift dan Aktivitas jadi tab Roster.
export const GRUP_KELOLA: GrupMenu[] = [
  {
    id: 'mulai',
    judul: 'Mulai',
    item: [
      { ke: '/kelola', label: 'Beranda', Ikon: House, akhir: true },
      { ke: '/kelola/keputusan', label: 'Kotak keputusan', Ikon: Tray, lencana: 'keputusan', juga: ['/kelola/riwayat'] },
    ],
  },
  {
    id: 'tim',
    judul: 'Tim',
    item: [
      { ke: '/kelola/karyawan', label: 'Karyawan', Ikon: IdentificationCard, perluPeran: true },
      { ke: '/kelola/organisasi', label: 'Organisasi', Ikon: Buildings, perluPeran: true },
    ],
  },
  {
    id: 'kehadiran',
    judul: 'Kehadiran',
    item: [
      {
        ke: '/kelola/roster', label: 'Roster', Ikon: CalendarCheck, perluPeran: true,
        juga: ['/kelola/shift'],
      },
      { ke: '/kelola/rekap', label: 'Rekap absensi', Ikon: Table },
      { ke: '/kelola/uang-makan', label: 'Uang makan', Ikon: Coins },
    ],
  },
  {
    id: 'payroll',
    judul: 'Payroll',
    item: [
      { ke: '/kelola/payroll/run', label: 'Run', Ikon: Play, perluPeran: true, finance: true },
      { ke: '/kelola/payroll/struktur', label: 'Struktur gaji', Ikon: Wallet, perluPeran: true },
      { ke: '/kelola/payroll/lembur', label: 'Lembur', Ikon: Clock, perluPeran: true },
      { ke: '/kelola/payroll/klaim', label: 'Klaim', Ikon: Receipt, perluPeran: true },
      { ke: '/kelola/payroll/laporan', label: 'Laporan', Ikon: FileText, perluPeran: true, finance: true },
      { ke: '/kelola/payroll/pengaturan', label: 'Pengaturan payroll', Ikon: SlidersHorizontal, perluPeran: true },
    ],
  },
  {
    id: 'aturan',
    judul: 'Aturan',
    item: [
      { ke: '/kelola/pengaturan', label: 'Pengaturan absensi', Ikon: Gear },
      { ke: '/kelola/aturan-izin', label: 'Aturan izin', Ikon: ListChecks },
      { ke: '/kelola/lokasi', label: 'Lokasi', Ikon: MapPin },
      { ke: '/kelola/kalender', label: 'Kalender libur', Ikon: CalendarBlank },
    ],
  },
  {
    id: 'lainnya',
    judul: 'Lainnya',
    lipat: true,
    item: [
      { ke: '/kelola/tiket', label: 'Tiket', Ikon: Ticket },
      { ke: '/kelola/disiplin', label: 'Disiplin', Ikon: Warning },
      { ke: '/kelola/saldo', label: 'Saldo', Ikon: Wallet },
      { ke: '/kelola/rekrutmen', label: 'Rekrutmen', Ikon: Users },
      { ke: '/kelola/onboarding', label: 'Onboarding', Ikon: Compass },
      { ke: '/kelola/kpi', label: 'KPI', Ikon: Target },
      { ke: '/kelola/penilaian', label: 'Penilaian', Ikon: Star },
      { ke: '/kelola/skor', label: 'Skor', Ikon: ChartBar },
    ],
  },
];

/** Is `pathname` inside this menu item (its own route or one of its tabs)? */
export function itemAktif(m: MenuItem, pathname: string): boolean {
  if (m.akhir) return pathname === m.ke;
  return [m.ke, ...(m.juga ?? [])].some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

// Tab pil antar-halaman satu layar: satu klik pindah sub-bagian tanpa lewat
// sidebar dulu. NavLink (bukan Tabs) karena ini navigasi rute, bukan panel.
export const TAB_JADWAL = [
  { ke: '/kelola/roster', label: 'Roster', akhir: true },
  { ke: '/kelola/roster/aktivitas', label: 'Aktivitas' },
  { ke: '/kelola/shift', label: 'Shift' },
];
