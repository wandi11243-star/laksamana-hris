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

// Settings topics, shared by the Pengaturan page and the Kelola sidebar
// (its sub-items), so both always list the same topics in the same order.
export type KunciTopik =
  | 'absensi'
  | 'cuti'
  | 'gaji'
  | 'lembur-klaim'
  | 'finance'
  | 'lokasi'
  | 'libur'
  | 'rekrutmen';

export interface TopikItem {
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

/** The topic for a route parameter; unknown or missing falls back to the first topic. */
export function topikDari(kunci: string | undefined): TopikItem {
  return DAFTAR_TOPIK.find((t) => t.kunci === kunci) ?? (DAFTAR_TOPIK[0] as TopikItem);
}
