import type { Icon } from '@phosphor-icons/react';
import {
  AddressBook,
  Briefcase,
  Buildings,
  CalendarBlank,
  CalendarCheck,
  ChartBar,
  ClockCounterClockwise,
  Coins,
  Compass,
  FileText,
  Gear,
  IdentificationCard,
  MapPin,
  Star,
  Table,
  Target,
  Ticket,
  Timer,
  Tray,
  TreeStructure,
  Users,
  Wallet,
  Warning,
} from '@phosphor-icons/react';

export type HubItem = {
  ke: string;
  label: string;
  Ikon: Icon;
  /** Tautan ke halaman index hub (akhir = persis, untuk Dasbor). */
  akhir?: boolean;
  /** Hanya tampil bila lingkup bukan kru-sendiri (master org & roster). */
  perluPeran?: boolean;
};

export type Hub = {
  id: string;
  judul: string;
  deskripsi: string;
  Ikon: Icon;
  item: HubItem[];
};

// Satu sumber kebenaran navigasi Kelola: dipakai sidebar (TataLetakKelola)
// dan indeks hub (DasborKelola). Urutan hub = frekuensi pakai: kerja harian
// dulu, konfigurasi yang jarang diubah paling akhir. Item pertama tiap hub
// adalah pintu utama hub itu (dipakai Dasbor sebagai tautan judul).
export const HUB_KELOLA: Hub[] = [
  {
    id: 'operasi',
    judul: 'Operasional',
    deskripsi: 'Keputusan harian: absen, pengajuan, tiket, rekap, disiplin.',
    Ikon: Tray,
    item: [
      { ke: '/kelola/antrean', label: 'Antrean', Ikon: Tray },
      { ke: '/kelola/pengajuan', label: 'Pengajuan', Ikon: FileText },
      { ke: '/kelola/koreksi-absen', label: 'Koreksi absen', Ikon: ClockCounterClockwise },
      { ke: '/kelola/tiket', label: 'Tiket', Ikon: Ticket },
      { ke: '/kelola/rekap', label: 'Rekap', Ikon: Table },
      { ke: '/kelola/disiplin', label: 'Disiplin', Ikon: Warning },
    ],
  },
  {
    id: 'organisasi',
    judul: 'Organisasi & talenta',
    deskripsi: 'Siapa kru kita: karyawan, struktur, divisi, jabatan, rekrutmen.',
    Ikon: IdentificationCard,
    item: [
      { ke: '/kelola/karyawan', label: 'Karyawan', Ikon: IdentificationCard, perluPeran: true },
      { ke: '/kelola/perubahan-profil', label: 'Perubahan profil', Ikon: AddressBook, perluPeran: true },
      { ke: '/kelola/struktur', label: 'Struktur', Ikon: TreeStructure, perluPeran: true },
      { ke: '/kelola/divisi', label: 'Divisi', Ikon: Buildings, perluPeran: true },
      { ke: '/kelola/jabatan', label: 'Jabatan', Ikon: Briefcase, perluPeran: true },
      { ke: '/kelola/rekrutmen', label: 'Rekrutmen', Ikon: Users },
      { ke: '/kelola/onboarding', label: 'Onboarding', Ikon: Compass },
    ],
  },
  {
    id: 'jadwal',
    judul: 'Jadwal & kinerja',
    deskripsi: 'Rencana dan nilai: roster, shift, kalender, KPI, penilaian.',
    Ikon: CalendarCheck,
    item: [
      { ke: '/kelola/roster', label: 'Roster', Ikon: CalendarCheck, perluPeran: true },
      { ke: '/kelola/shift', label: 'Shift', Ikon: Timer, perluPeran: true },
      { ke: '/kelola/kalender', label: 'Kalender', Ikon: CalendarBlank },
      { ke: '/kelola/kpi', label: 'KPI', Ikon: Target },
      { ke: '/kelola/penilaian', label: 'Penilaian', Ikon: Star },
      { ke: '/kelola/skor', label: 'Skor', Ikon: ChartBar },
    ],
  },
  {
    id: 'hak',
    judul: 'Hak & pengaturan',
    deskripsi: 'Angka dan konfigurasi: saldo, uang makan, lokasi, aturan.',
    Ikon: Gear,
    item: [
      { ke: '/kelola/saldo', label: 'Saldo', Ikon: Wallet },
      { ke: '/kelola/uang-makan', label: 'Uang makan', Ikon: Coins },
      { ke: '/kelola/lokasi', label: 'Lokasi', Ikon: MapPin },
      { ke: '/kelola/pengaturan', label: 'Pengaturan', Ikon: Gear },
    ],
  },
];

// Tab pil antar-halaman satu hub: satu klik pindah sub-bagian tanpa lewat
// sidebar dulu. NavLink (bukan Tabs) karena ini navigasi rute, bukan panel.
export const TAB_ORGANISASI = [
  { ke: '/kelola/karyawan', label: 'Karyawan' },
  { ke: '/kelola/perubahan-profil', label: 'Perubahan profil' },
  { ke: '/kelola/struktur', label: 'Struktur' },
  { ke: '/kelola/divisi', label: 'Divisi' },
  { ke: '/kelola/jabatan', label: 'Jabatan' },
];

export const TAB_JADWAL = [
  { ke: '/kelola/roster', label: 'Roster' },
  { ke: '/kelola/shift', label: 'Shift' },
];
