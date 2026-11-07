import type { Icon } from '@phosphor-icons/react';
import {
  Buildings,
  CalendarCheck,
  ChartBar,
  Coins,
  Compass,
  FileText,
  Gear,
  House,
  IdentificationCard,
  Play,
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
      { ke: '/kelola/rekrutmen', label: 'Rekrutmen', Ikon: Users },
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
      { ke: '/kelola/saldo', label: 'Saldo cuti', Ikon: Wallet },
    ],
  },
  {
    id: 'payroll',
    judul: 'Payroll',
    item: [
      { ke: '/kelola/payroll/run', label: 'Gaji Bulanan', Ikon: Play, perluPeran: true, finance: true },
      { ke: '/kelola/payroll/struktur', label: 'Struktur gaji', Ikon: Wallet, perluPeran: true },
      { ke: '/kelola/payroll/laporan', label: 'Laporan', Ikon: FileText, perluPeran: true, finance: true },
    ],
  },
  {
    id: 'aturan',
    judul: 'Pengaturan',
    item: [
      {
        ke: '/kelola/pengaturan',
        label: 'Pengaturan',
        Ikon: Gear,
        juga: [
          '/kelola/payroll/pengaturan',
          '/kelola/aturan-izin',
          '/kelola/lokasi',
          '/kelola/kalender',
        ],
      },
    ],
  },
  {
    id: 'lainnya',
    judul: 'Lainnya',
    lipat: true,
    item: [
      { ke: '/kelola/tiket', label: 'Tiket', Ikon: Ticket },
      { ke: '/kelola/disiplin', label: 'Disiplin', Ikon: Warning },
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

// Unified single-row roster tabs across Roster, Aktivitas, and Shift.
export const TAB_ROSTER = [
  { id: 'ringkasan', label: 'Ringkasan', ke: '/kelola/roster?tampilan=ringkasan' },
  { id: 'grid', label: 'Jadwal', ke: '/kelola/roster?tampilan=grid' },
  { id: 'rekap', label: 'Rekap', ke: '/kelola/roster?tampilan=rekap' },
  { id: 'riwayat', label: 'Riwayat', ke: '/kelola/roster?tampilan=riwayat' },
  { id: 'aktivitas', label: 'Aktivitas', ke: '/kelola/roster/aktivitas' },
  { id: 'shift', label: 'Shift', ke: '/kelola/shift' },
];

export const TAB_JADWAL = TAB_ROSTER;
