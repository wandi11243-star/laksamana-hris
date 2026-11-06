// Reimbursement rules shown before a filing leaves the phone. The plafon comes
// from the server settings; the server validates again and owns the queue.

import type { KategoriKlaim } from '../payroll/pengaturan';

export const KATEGORI_KLAIM: KategoriKlaim[] = ['bbm', 'parkir', 'atk', 'medis', 'dinas'];

export const LABEL_KATEGORI: Record<KategoriKlaim, string> = {
  bbm: 'BBM',
  parkir: 'Parkir',
  atk: 'ATK',
  medis: 'Medis',
  dinas: 'Dinas',
};

export interface MasukKlaim {
  kategori: string;
  nominal: number;
  /** Receipt photo is attached (camera shot or gallery pick). */
  strukAda: boolean;
  /** Already-used plafon this run month (crew + HR see the same math). */
  terpakai?: number;
}

export interface HasilKlaim {
  lolos: boolean;
  alasan?: string;
}

export function validasiKlaim(masuk: MasukKlaim, plafonKlaim: Record<KategoriKlaim, number>): HasilKlaim {
  if (!masuk.strukAda) return { lolos: false, alasan: 'Foto struk wajib dilampirkan.' };
  const kategori = masuk.kategori.trim().toLowerCase();
  if (!(KATEGORI_KLAIM as string[]).includes(kategori)) {
    return { lolos: false, alasan: `Kategori "${masuk.kategori.trim() || '–'}" tidak dikenal.` };
  }
  if (!Number.isFinite(masuk.nominal) || masuk.nominal <= 0) {
    return { lolos: false, alasan: 'Nominal klaim harus lebih dari Rp0.' };
  }
  const plafon = plafonKlaim[kategori as KategoriKlaim] ?? 0;
  if (!(plafon > 0)) {
    return { lolos: false, alasan: `Plafon ${LABEL_KATEGORI[kategori as KategoriKlaim]} belum ditetapkan HR.` };
  }
  if (masuk.nominal + (masuk.terpakai ?? 0) > plafon) {
    return { lolos: false, alasan: `Melebihi plafon ${LABEL_KATEGORI[kategori as KategoriKlaim]} Rp${plafon.toLocaleString('id-ID')}/bulan.` };
  }
  return { lolos: true };
}

export type StatusKlaim = 'menunggu-kepala' | 'menunggu-hr' | 'disetujui' | 'ditolak';

export interface PengajuanKlaim {
  id: string;
  kategori: KategoriKlaim;
  nominal: number;
  tanggal: string;
  strukNama: string;
  adaStruk: boolean;
  oleh: string;
  status: StatusKlaim;
  bulan: string;
}

export function akumulasiKlaim(kategori: string, bulan: string, items: PengajuanKlaim[]): number {
  const k = kategori.trim().toLowerCase();
  return items
    .filter((i) => i.kategori === k && i.bulan === bulan && i.status !== 'ditolak')
    .reduce((a, i) => a + i.nominal, 0);
}
