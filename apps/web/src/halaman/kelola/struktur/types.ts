// Types for the salary structure screen (HRIS).
// Aligns with server catalog (komponenGaji) and employee allowance rows.

import type { Karyawan } from '@laksamana/api';
import type { StrukturKaryawan } from '@/lib/payroll-api';

export type TabKaryawan = 'semua' | 'belum' | 'sudah';

export type KaryawanProfilRingkas = Pick<
  Karyawan,
  'user_id' | 'nama' | 'divisi' | 'jabatan' | 'status_kerja'
>;

export interface BarisKatalogForm {
  /** Component code (empty for legacy non-coded rows). */
  kode?: string;
  /** Allowance display name. */
  nama: string;
  /** Fixed monthly allowance amount. */
  nominal: number;
  /** Whether allowance is subject to income tax (TER/PPh 21). */
  kenaPajak: boolean;
  /** Whether allowance is subject to BPJS calculations. */
  kenaBpjs: boolean;
  /** True if component code is marked inactive in HR settings. */
  nonaktif?: boolean;
  /** True if component was not present in employee's saved rows. */
  baru?: boolean;
  /** Brief Indonesian explanation of leave deduction rules. */
  aturanCuti: string;
  /** Optional note or warning for legacy allowance rows. */
  catatan?: string;
}

export interface FormStrukturData {
  pokok: number;
  tunjangan: BarisKatalogForm[];
  /** Personal daily meal allowance rate in IDR; null means fallback to division rate. */
  tarifMakan: number | null;
  bank: string;
  rekening: string;
  npwp: string;
  ptkp: string;
  status: 'probation' | 'tetap';
}

export interface PresensiSimulasi {
  hariKerja: number;
  hadir: number;
  cuti: number;
  ph: number;
  izinDibayar: number;
  izinTakDibayar: number;
  alpa: number;
}

export interface KaryawanStrukturItem extends KaryawanProfilRingkas {
  sudahDiisi: boolean;
  struktur?: StrukturKaryawan;
}
