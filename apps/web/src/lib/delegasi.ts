import type { Delegasi, Pengajuan, StatusDelegasi } from '@laksamana/api';
import { selisihHariWib } from './tanggal-wib';

export const LABEL_STATUS_DELEGASI: Record<StatusDelegasi, string> = {
  AKTIF: 'Aktif',
  AKAN_DATANG: 'Mendatang',
  SELESAI: 'Selesai',
  DIBATALKAN: 'Dibatalkan',
};

/** Remaining time label: `sampai` is inclusive, so the last day still counts as 1 day left. */
export function teksSisaDelegasi(d: Pick<Delegasi, 'status' | 'mulai' | 'sampai'>, hariIni: string): string {
  if (d.status === 'AKTIF') {
    const sisa = selisihHariWib(hariIni, d.sampai) + 1;
    return sisa <= 1 ? 'Berakhir hari ini' : `Sisa ${sisa} hari`;
  }
  if (d.status === 'AKAN_DATANG') {
    const lagi = selisihHariWib(hariIni, d.mulai);
    return lagi <= 1 ? 'Mulai besok' : `Mulai ${lagi} hari lagi`;
  }
  return '';
}

/**
 * The Kepala a wakil represented on this request's approval chain, or null
 * when a real Kepala (or HR) decided. The API only exposes the wakil's id on
 * the step, so the name shown is the Kepala-step decider (`head_oleh`).
 */
export function jejakMewakili(p: Pick<Pengajuan, 'tahapan' | 'head_oleh'>): { oleh: string; kepala: string } | null {
  const tahap = (p.tahapan ?? []).find((t) => typeof t.mewakili === 'string' && t.mewakili !== '');
  if (!tahap?.mewakili) return null;
  return { oleh: p.head_oleh.trim() !== '' ? p.head_oleh : 'wakil', kepala: tahap.mewakili };
}

export function teksMewakili(p: Pick<Pengajuan, 'tahapan' | 'head_oleh'>): string | null {
  const j = jejakMewakili(p);
  return j ? `Diputus oleh ${j.oleh}, mewakili ${j.kepala}` : null;
}

/** Same pair for lembur, klaim and other trails that carry plain names. */
export function teksMewakiliNama(oleh: string, kepala: string): string {
  return `Diputus oleh ${oleh.trim() !== '' ? oleh : 'wakil'}, mewakili ${kepala}`;
}

export function labelJenisKalender(jenis: string): string {
  if (jenis === 'NASIONAL') return 'Libur nasional';
  if (jenis === 'CUTI_BERSAMA') return 'Cuti bersama';
  return 'Libur perusahaan';
}
