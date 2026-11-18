import type {
  DwKoreksiBaris, DwKoreksiBody, DwKoreksiPutusBody, DwKoreksiSaya, DwKoreksiStatus, DwRiwayat, DwRiwayatBaris, DwUpah,
} from '@laksamana/api';
import { ApiError, klien } from './api';
import { KUNCI_DW } from './dw';
import { useQueryAman } from './query-aman';
import { labelTanggalPanjang } from './tanggal-wib';

// Phase 4 of DW attendance (#427): the DW's own history, weekly pay and
// attendance corrections, plus the HRD queue that decides them. The server
// owns every rule (who may correct what, locked weeks); this file only reads,
// writes and words the answers.

/** Every query of the DW's own phase-4 screens; one invalidation refreshes them all. */
export const KUNCI_DW_SAYA = ['dw-saya'];

export const useRiwayatSaya = (bulan: string) =>
  useQueryAman<DwRiwayat>([...KUNCI_DW_SAYA, 'riwayat', bulan], () => klien.get<DwRiwayat>(`/hris/me/dw-riwayat?bulan=${bulan}`), { staleTime: 30_000 });

export const useUpahSaya = (minggu: string) =>
  useQueryAman<DwUpah>([...KUNCI_DW_SAYA, 'upah', minggu], () => klien.get<DwUpah>(`/hris/me/dw-upah?minggu=${minggu}`), { staleTime: 30_000 });

export const useKoreksiSaya = () =>
  useQueryAman<DwKoreksiSaya[]>([...KUNCI_DW_SAYA, 'koreksi'], () => klien.get<DwKoreksiSaya[]>('/hris/me/dw-koreksi'), { staleTime: 30_000 });

export const kirimKoreksi = (b: DwKoreksiBody) => klien.post('/hris/me/dw-koreksi', b);
export const batalKoreksi = (id: string) => klien.post(`/hris/me/dw-koreksi/${encodeURIComponent(id)}/batal`, {});

export type SaringKoreksi = 'MENUNGGU' | 'SEMUA';

/** Under KUNCI_DW so every DW write that refreshes the bootstrap refreshes this queue too. */
export const kunciKoreksiHrd = (saring: SaringKoreksi) => [...KUNCI_DW, 'koreksi', saring];

/** Correction queue for HRD. null = no access (403): the tab stays hidden, no error. */
export function useKoreksiHrd(saring: SaringKoreksi, aktif = true) {
  return useQueryAman<DwKoreksiBaris[] | null>(
    kunciKoreksiHrd(saring),
    async () => {
      try {
        return await klien.get<DwKoreksiBaris[]>(`/hris/dw/koreksi?status=${saring}`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
    { enabled: aktif, staleTime: 30_000 },
  );
}

export const putusKoreksi = (id: string, b: DwKoreksiPutusBody) =>
  klien.post(`/hris/dw/koreksi/${encodeURIComponent(id)}/putus`, b);

export const STATUS_KOREKSI: Record<DwKoreksiStatus, string> = {
  MENUNGGU: 'Menunggu HR',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  DIBATALKAN: 'Dibatalkan',
};
export const VARIAN_KOREKSI = { MENUNGGU: 'tunggu', DISETUJUI: 'sukses', DITOLAK: 'tolak', DIBATALKAN: 'netral' } as const;

/** Server rules worded for a day worker; anything else shows the server's own message. */
const PESAN_KOREKSI: Record<string, string> = {
  minggu_lunas: 'Upah minggu itu sudah dibayar, jadi absennya tidak bisa diubah lagi.',
  koreksi_sudah_ada: 'Koreksi untuk shift ini sudah diajukan. Tunggu keputusan HR.',
};
export function pesanKoreksi(e: unknown, cadangan: string): string {
  if (!(e instanceof ApiError)) return cadangan;
  return PESAN_KOREKSI[e.code] ?? (e.message !== '' ? e.message : cadangan);
}

/**
 * What a row can be corrected for. No punch-in on record (not hadir): the DW
 * says when they came in. Punch-in but no clock-out: when they left. Otherwise nothing.
 */
export function jenisKoreksiBaris(b: Pick<DwRiwayatBaris, 'hadir' | 'absen'>): 'HADIR' | 'PULANG' | null {
  if (b.hadir === 'ALFA' || b.hadir === '') return 'HADIR';
  if (b.absen?.masuk && !b.absen.pulang) return 'PULANG';
  return null;
}

export const JUDUL_JENIS = {
  HADIR: 'Saya hadir tapi tercatat tidak hadir',
  PULANG: 'Lupa atau salah absen pulang',
} as const;

/** "08:10:00" -> "08:10". */
export const jamPendek = (j: string | null | undefined): string => (j ?? '').slice(0, 5);

// ---------------------------------------------------------------- month and week

export function geserBulan(bulan: string, n: number): string {
  const d = new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)) - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "2026-11" -> "November 2026". */
export const labelBulan = (bulan: string): string => labelTanggalPanjang(`${bulan}-01`).replace(/^1 /, '');
