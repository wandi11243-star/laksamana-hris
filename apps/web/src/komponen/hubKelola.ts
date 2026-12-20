import type { Icon } from '@phosphor-icons/react';
import {
  Buildings,
  CalendarCheck,
  ChartBar,
  Compass,
  FileText,
  Gear,
  Handshake,
  Hourglass,
  House,
  IdentificationCard,
  Key,
  Money,
  ShieldCheck,
  Stack,
  Star,
  Table,
  Target,
  Ticket,
  Tray,
  Users,
  UsersThree,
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
  /** Hanya HR penuh (lingkup 'semua'); kepala divisi tidak melihat item ini. */
  hanyaHr?: boolean;
  /** Hanya superadmin (Kelola Akses). */
  hanyaSuper?: boolean;
  /** Hanya untuk akun dengan akses modul DW (kunci `dw`): disaring TataLetakKelola. */
  perluDw?: boolean;
  /** Rute yang juga terbuka untuk pengguna Finance-saja. */
  finance?: boolean;
  /** Rute lain yang termasuk item ini (tab satu layar), untuk status aktif. */
  juga?: string[];
  /** Lencana jumlah: diisi TataLetakKelola untuk Kotak keputusan. */
  lencana?: 'keputusan' | 'karir';
};

export type GrupMenu = {
  id: string;
  judul: string;
  item: MenuItem[];
};

// Single source of truth for Kelola navigation. HR starts at decisions
// waiting for them, then routine work. As in Office, a screen with several
// parts (Roster, Rekrutmen, Pengaturan) gets one sidebar row and shows its
// parts as tabs on the page.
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
      { ke: '/kelola/dw', label: 'Jadwal Parttime', Ikon: UsersThree, perluDw: true },
      { ke: '/kelola/rekrutmen', label: 'Rekrutmen', Ikon: Users, lencana: 'karir' },
      { ke: '/kelola/delegasi', label: 'Delegasi persetujuan', Ikon: Handshake, perluPeran: true, hanyaHr: true },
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
      { ke: '/kelola/saldo', label: 'Saldo cuti', Ikon: Hourglass },
    ],
  },
  {
    id: 'payroll',
    judul: 'Payroll',
    item: [
      { ke: '/kelola/payroll/run', label: 'Gaji bulanan', Ikon: Money, perluPeran: true, finance: true, juga: ['/kelola/payroll/slip', '/kelola/payroll/lembur', '/kelola/payroll/klaim'] },
      { ke: '/kelola/payroll/upah-harian', label: 'Upah Parttime', Ikon: CalendarCheck, perluPeran: true },
      { ke: '/kelola/payroll/struktur', label: 'Struktur gaji', Ikon: Stack, perluPeran: true },
      { ke: '/kelola/payroll/laporan', label: 'Laporan gaji', Ikon: FileText, perluPeran: true, finance: true },
    ],
  },
  {
    id: 'aturan',
    judul: 'Kontrol',
    item: [
      { ke: '/kelola/akses', label: 'Kelola akses', Ikon: Key, hanyaSuper: true },
      { ke: '/kelola/catatan-akses', label: 'Catatan akses', Ikon: ShieldCheck, hanyaHr: true },
      {
        ke: '/kelola/pengaturan',
        label: 'Pengaturan',
        Ikon: Gear,
        juga: ['/kelola/payroll/pengaturan', '/kelola/aturan-izin', '/kelola/lokasi', '/kelola/kalender'],
      },
    ],
  },
  {
    id: 'lainnya',
    judul: 'Lainnya',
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
