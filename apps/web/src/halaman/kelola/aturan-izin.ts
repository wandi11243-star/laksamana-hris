// Shared types for the leave-policy screen and the approval-path preview.
// English comments; user-facing strings stay in UI files (Indonesian).
// Primary source: GET /hris/izin-policy/preview
// (divisi_id, jenis, dari required, sampai optional) and GET/PUT
// /hris/izin-policy. pratinjauLokal stays as a network-error fallback only.

import type { JenisPengajuan } from '@laksamana/api';

export type PeranTahap =
  | 'ATASAN_LANGSUNG'
  | 'KEPALA_DIVISI'
  | 'HR'
  | 'FINANCE'
  | 'ORANG_TERTENTU';

export type AturanTahap = 'SATU_CUKUP' | 'SEMUA_HARUS_SETUJU';

export interface TahapIzin {
  urutan: number;
  peran: PeranTahap;
  aturan: AturanTahap;
  min_hari: number | null;
  orang_user_id?: string | null;
  orang_nama?: string;
}

export const PERAN_OPSI: { kunci: PeranTahap; label: string }[] = [
  { kunci: 'ATASAN_LANGSUNG', label: 'Atasan langsung' },
  { kunci: 'KEPALA_DIVISI', label: 'Kepala divisi' },
  { kunci: 'HR', label: 'HR' },
  { kunci: 'FINANCE', label: 'Finance' },
  { kunci: 'ORANG_TERTENTU', label: 'Orang tertentu' },
];

export const ATURAN_OPSI: { kunci: AturanTahap; label: string }[] = [
  { kunci: 'SATU_CUKUP', label: 'Satu cukup' },
  { kunci: 'SEMUA_HARUS_SETUJU', label: 'Semua harus setuju' },
];

export const JENIS_OPSI: { kunci: JenisPengajuan; label: string }[] = [
  { kunci: 'CUTI', label: 'Cuti' },
  { kunci: 'PH', label: 'PH (libur pengganti)' },
  { kunci: 'IZIN', label: 'Izin' },
];

export function labelPeran(peran: PeranTahap): string {
  return PERAN_OPSI.find((o) => o.kunci === peran)?.label ?? peran;
}

// Network-error fallback only: mirrors the default policy (short leave goes
// through the division head then HR; 4+ work days add Finance; IZIN only
// needs the division head). The preview endpoint is the primary source.
export function pratinjauLokal(jenis: JenisPengajuan, hari: number): TahapIzin[] {
  if (jenis === 'IZIN') {
    return [{ urutan: 1, peran: 'KEPALA_DIVISI', aturan: 'SATU_CUKUP', min_hari: null }];
  }
  const tahap: TahapIzin[] = [
    { urutan: 1, peran: 'KEPALA_DIVISI', aturan: 'SATU_CUKUP', min_hari: null },
    { urutan: 2, peran: 'HR', aturan: 'SATU_CUKUP', min_hari: null },
  ];
  if (jenis === 'CUTI' && hari >= 4) {
    tahap.push({ urutan: 3, peran: 'FINANCE', aturan: 'SATU_CUKUP', min_hari: 4 });
  }
  return tahap;
}

/** Preview endpoint answer: {jenis, hari, tahapan:[...]}. */
export interface PratinjauJawab {
  jenis: string;
  hari: number;
  tahapan: TahapIzin[];
}

/** Preview request path: dari required, sampai optional. */
export function queryPratinjau(divisiId: string, jenis: JenisPengajuan, dari: string, sampai: string): string {
  const q = new URLSearchParams({ divisi_id: divisiId, jenis, dari });
  if (sampai !== '') q.set('sampai', sampai);
  return `/hris/izin-policy/preview?${q}`;
}

/** Inclusive calendar-day count of [dari, sampai]; 1 when empty/invalid. */
export function rentangHari(dari: string, sampai: string): number {
  if (dari === '') return 1;
  const akhir = sampai === '' ? dari : sampai;
  const ms = Date.parse(`${akhir}T00:00:00`) - Date.parse(`${dari}T00:00:00`);
  if (!Number.isFinite(ms) || ms < 0) return 1;
  return Math.round(ms / 86400000) + 1;
}

export interface TahapSimpan {
  peran: PeranTahap;
  aturan: AturanTahap;
  min_hari: number | null;
  orang_user_id: string | null;
}

export interface KebijakanSimpan {
  divisi_id: string;
  jenis: JenisPengajuan;
  nama: string;
  aktif: boolean;
  tahapan: TahapSimpan[];
}

/** PUT /hris/izin-policy body: {policies:[...]}. */
export function badanSimpan(divisiId: string, jenis: JenisPengajuan, nama: string, baris: TahapIzin[]): {
  policies: KebijakanSimpan[];
} {
  return {
    policies: [
      {
        divisi_id: divisiId,
        jenis,
        nama,
        aktif: true,
        tahapan: baris.map((t) => ({
          peran: t.peran,
          aturan: t.aturan,
          min_hari: t.min_hari,
          orang_user_id: t.orang_user_id ?? null,
        })),
      },
    ],
  };
}
