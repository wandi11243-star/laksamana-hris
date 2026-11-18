import type { DwDadakanBaris, DwDadakanSahkanBody, DwDadakanStatus, DwDadakanTolakBody } from '@laksamana/api';
import { ApiError, klien } from './api';
import { KUNCI_DW, geserHariWib } from './dw';
import { useQueryAman } from './query-aman';
import { hariIniWib } from './tanggal-wib';

// "DW dadakan" (#427 phase 3): a DW punched on a day without an approved
// assignment. HRD validates (sahkan) or rejects (tolak) later; a rejected day
// is not paid. The server owns the rules and decides who may read the queue.

export type SaringDadakan = 'MENUNGGU' | 'SEMUA';

export const STATUS_DADAKAN: Record<DwDadakanStatus, string> = {
  MENUNGGU: 'Menunggu disahkan',
  DISAHKAN: 'Disahkan',
  DITOLAK: 'Ditolak',
};

/** Under KUNCI_DW, so every DW write that refreshes the bootstrap refreshes the queue too. */
export const kunciDadakan = (saring: SaringDadakan) => [...KUNCI_DW, 'dadakan', saring];

/**
 * Dadakan rows for HRD. null = no access (403): the tab stays hidden, no error.
 * SEMUA is bounded to the last 60 days so the list stays short.
 */
export function useDadakan(saring: SaringDadakan, aktif = true) {
  return useQueryAman<DwDadakanBaris[] | null>(
    kunciDadakan(saring),
    async () => {
      const hari = hariIniWib();
      const q = saring === 'MENUNGGU' ? 'status=MENUNGGU' : `status=SEMUA&dari=${geserHariWib(hari, -60)}&sampai=${hari}`;
      try {
        return await klien.get<DwDadakanBaris[]>(`/hris/dw/dadakan?${q}`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 403) return null;
        throw e;
      }
    },
    { enabled: aktif, staleTime: 30_000 },
  );
}

export const sahkanDadakan = (b: DwDadakanSahkanBody) => klien.post('/hris/dw/dadakan/sahkan', b);
export const tolakDadakan = (b: DwDadakanTolakBody) => klien.post('/hris/dw/dadakan/tolak', b);

export interface BenderaDadakan {
  kunci: 'luar_area' | 'wajah' | 'lupa_pulang';
  label: string;
}

/** What HRD should look at twice: outside the area (with distance), face mismatch, forgotten clock-out. */
export function bendera(b: DwDadakanBaris): BenderaDadakan[] {
  const hasil: BenderaDadakan[] = [];
  const titik = [b.masuk, b.pulang].filter((p): p is NonNullable<typeof p> => p !== null);
  const luar = titik.find((p) => p.dalam_area === false);
  if (luar) hasil.push({ kunci: 'luar_area', label: luar.jarak_m != null ? `Di luar area (${Math.round(luar.jarak_m)} m)` : 'Di luar area' });
  if (titik.some((p) => p.wajah_cocok === false)) hasil.push({ kunci: 'wajah', label: 'Wajah tidak cocok' });
  if (b.lupa_pulang) hasil.push({ kunci: 'lupa_pulang', label: 'Lupa absen pulang' });
  return hasil;
}

/** "Masuk 08:10 · Pulang 17:02", "Masuk 08:10" or "Belum ada absen". */
export function jamDadakan(masuk: string | null | undefined, pulang: string | null | undefined): string {
  const bagian = [masuk ? `Masuk ${masuk}` : '', pulang ? `Pulang ${pulang}` : ''].filter(Boolean);
  return bagian.length > 0 ? bagian.join(' · ') : 'Belum ada absen';
}

export const VARIAN_DADAKAN = { MENUNGGU: 'tunggu', DISAHKAN: 'sukses', DITOLAK: 'tolak' } as const;
