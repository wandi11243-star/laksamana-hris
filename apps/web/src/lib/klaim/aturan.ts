// Reimbursement claim rules (Task 5): pure validation plus a tiny local
// proposal store. Every business number arrives via PengaturanPayroll — never
// hardcoded here. The proposal store rides on the payroll antrean
// (tambahAntrean/hapusAntrean) so kunciRun stays blocked while a claim item
// is still pending, with the detail kept under its own key.

import type { KategoriKlaim, PengaturanPayroll } from '../payroll-store/pengaturan';
import { pengaturanBawaan } from '../payroll-store/pengaturan';
import {
  daftarAntrean,
  hapusAntrean,
  kunciIdempotenBaru,
  tambahAntrean,
  ulidBaru,
} from '../payroll-store/simpan';
import type { AntreanItem } from '../payroll-store/tipe';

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
  tanggal?: string; // YYYY-MM-DD
  /** Already-used plafon this run month (crew + HR see the same math). */
  terpakai?: number;
}

export interface HasilKlaim {
  lolos: boolean;
  alasan?: string;
}

export function validasiKlaim(masuk: MasukKlaim, pengaturan: PengaturanPayroll = pengaturanBawaan): HasilKlaim {
  if (!masuk.strukAda) return { lolos: false, alasan: 'Foto struk wajib dilampirkan.' };
  const kategori = masuk.kategori.trim().toLowerCase();
  if (!(KATEGORI_KLAIM as string[]).includes(kategori)) {
    return { lolos: false, alasan: `Kategori "${masuk.kategori.trim() || '–'}" tidak dikenal.` };
  }
  if (!Number.isFinite(masuk.nominal) || masuk.nominal <= 0) {
    return { lolos: false, alasan: 'Nominal klaim harus lebih dari Rp0.' };
  }
  const plafon = pengaturan.plafonKlaim[kategori as KategoriKlaim] ?? 0;
  if (!(plafon > 0)) {
    return { lolos: false, alasan: `Plafon ${LABEL_KATEGORI[kategori as KategoriKlaim]} belum ditetapkan HR.` };
  }
  const terpakai = masuk.terpakai ?? 0;
  if (masuk.nominal + terpakai > plafon) {
    return { lolos: false, alasan: `Melebihi plafon ${LABEL_KATEGORI[kategori as KategoriKlaim]} Rp${plafon.toLocaleString('id-ID')}/bulan.` };
  }
  return { lolos: true };
}

// Cut-off gate: dates after cutOffTanggal belong to next month's run and are
// paid together with that month's salary.
export function bulanRunKlaim(tanggalISO: string, cutOffTanggal: number): string {
  const [t, b, h] = tanggalISO.split('-').map(Number);
  if (!t || !b || !h) return tanggalISO.slice(0, 7);
  if (h <= cutOffTanggal) return `${t}-${String(b).padStart(2, '0')}`;
  const d = new Date(Date.UTC(t, b - 1, 1));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function lewatCutOff(tanggalISO: string, cutOffTanggal: number): boolean {
  const h = Number(tanggalISO.split('-')[2]);
  return Number.isFinite(h) && h > cutOffTanggal;
}

export type StatusKlaim = 'menunggu-kepala' | 'menunggu-hr' | 'disetujui' | 'ditolak';

export interface PengajuanKlaim {
  id: string;
  antreanId: string;
  kategori: KategoriKlaim;
  nominal: number;
  tanggal: string;
  strukNama: string;
  catatan: string;
  oleh: string;
  status: StatusKlaim;
  dibuat: string;
  idempotencyKey: string;
  bulan: string;
}

const KUNCI_KLAIM = 'hris_klaim_v1';

function bacaKlaim(): { items: PengajuanKlaim[]; kunci: Record<string, string> } {
  try {
    const mentah = localStorage.getItem(KUNCI_KLAIM);
    if (!mentah) return { items: [], kunci: {} };
    const o = JSON.parse(mentah) as Partial<{ items: PengajuanKlaim[]; kunci: Record<string, string> }>;
    return {
      items: Array.isArray(o.items) ? o.items : [],
      kunci: typeof o.kunci === 'object' && o.kunci !== null ? o.kunci : {},
    };
  } catch {
    return { items: [], kunci: {} };
  }
}

function tulisKlaim(v: { items: PengajuanKlaim[]; kunci: Record<string, string> }): void {
  try {
    localStorage.setItem(KUNCI_KLAIM, JSON.stringify(v));
  } catch {
    throw new Error('Penyimpanan lokal penuh — perubahan tidak tersimpan. Hapus data lama atau pakai peramban lain lalu coba lagi.');
  }
}

function namaPengaju(): string {
  try {
    return localStorage.getItem('hris_nama') || 'Kru';
  } catch {
    return 'Kru';
  }
}

// Crew submit: idempotent per key, joins the payroll queue so the month
// cannot lock while this item is pending. Validation runs here (never trust
// the button-disabled state alone); the plafon counts what this month
// already holds.
export function ajukanKlaim(
  masuk: Omit<MasukKlaim, 'strukAda' | 'terpakai'> & { tanggal: string; strukNama: string; catatan?: string },
  pengaturan: PengaturanPayroll,
  opsi?: { idempotencyKey?: string },
): PengajuanKlaim {
  const kunci = opsi?.idempotencyKey ?? kunciIdempotenBaru();
  const b = bacaKlaim();
  const adaId = b.kunci[kunci];
  const ada = adaId ? b.items.find((i) => i.id === adaId) : undefined;
  if (ada) return { ...ada };

  const bulan = bulanRunKlaim(masuk.tanggal, pengaturan.cutOffTanggal);
  const terpakai = akumulasiKlaim(masuk.kategori, bulan, b.items);
  const { lolos, alasan } = validasiKlaim({ ...masuk, strukAda: masuk.strukNama.trim() !== '', terpakai }, pengaturan);
  if (!lolos) throw new Error(alasan ?? 'Klaim ditolak.');

  const antre: AntreanItem = tambahAntrean(bulan, 'klaim', { idempotencyKey: kunci });
  const item: PengajuanKlaim = {
    id: ulidBaru(),
    antreanId: antre.id,
    kategori: masuk.kategori.trim().toLowerCase() as KategoriKlaim,
    nominal: masuk.nominal,
    tanggal: masuk.tanggal,
    strukNama: masuk.strukNama.trim(),
    catatan: (masuk.catatan ?? '').trim(),
    oleh: namaPengaju(),
    status: 'menunggu-kepala',
    dibuat: new Date().toISOString(),
    idempotencyKey: kunci,
    bulan,
  };
  b.items = [...b.items, item];
  b.kunci[kunci] = item.id;
  tulisKlaim(b);
  return { ...item };
}

export function daftarKlaim(): PengajuanKlaim[] {
  return bacaKlaim().items.map((i) => ({ ...i }));
}

export function antreanKlaimAktif(): number {
  return daftarAntrean().filter((a) => a.jenis === 'klaim').length;
}

// Monthly plafon usage for one kategori in one run month; rejected items do
// not consume plafon.
export function akumulasiKlaim(kategori: string, bulan: string, items: PengajuanKlaim[] = daftarKlaim()): number {
  const k = kategori.trim().toLowerCase();
  return items
    .filter((i) => i.kategori === k && i.bulan === bulan && i.status !== 'ditolak')
    .reduce((a, i) => a + i.nominal, 0);
}

// Two-stage approval: kepala moves menunggu-kepala → menunggu-hr, HR settles
// it. A settled item leaves the payroll queue so the month can lock.
export function putuskanKlaim(id: string, setuju: boolean, tahap: 'kepala' | 'hr'): PengajuanKlaim {
  const b = bacaKlaim();
  const item = b.items.find((i) => i.id === id);
  if (!item) throw new Error('Pengajuan klaim tidak ditemukan.');
  if (tahap === 'kepala') {
    if (item.status !== 'menunggu-kepala') throw new Error('Item ini sudah lewat tahap kepala.');
    item.status = setuju ? 'menunggu-hr' : 'ditolak';
  } else {
    if (item.status !== 'menunggu-hr') throw new Error('Item ini belum sampai tahap HR.');
    item.status = setuju ? 'disetujui' : 'ditolak';
  }
  if (item.status === 'disetujui' || item.status === 'ditolak') {
    try {
      hapusAntrean(item.antreanId);
    } catch {
      // Queue already cleared (e.g. older build): the verdict still stands.
    }
  }
  tulisKlaim(b);
  return { ...item };
}
