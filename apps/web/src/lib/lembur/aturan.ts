// Overtime rules (Task 4): pure validation plus a tiny local proposal
// store. Every business number arrives via PengaturanPayroll — never
// hardcoded here. The proposal store rides on the payroll antrean
// (tambahAntrean/hapusAntrean) so kunciRun stays blocked while an overtime
// item is still pending, with the detail kept under its own key.

import type { PengaturanPayroll } from '../payroll-store/pengaturan';
import {
  daftarAntrean,
  hapusAntrean,
  kunciIdempotenBaru,
  tambahAntrean,
  ulidBaru,
} from '../payroll-store/simpan';
import type { AntreanItem } from '../payroll-store/tipe';

export interface MasukLembur {
  mulai: string; // HH:MM
  selesai: string; // HH:MM, same day
  tanggal?: string; // YYYY-MM-DD
  jabatan: string;
  /** Kepala sudah memberi persetujuan awal sebelum lembur dikerjakan. */
  praSetuju?: boolean;
  /** Tanggalnya merah (libur nasional) menurut kalender. */
  tanggalMerah?: boolean;
  /** HR memberi flag khusus untuk lembur di tanggal merah. */
  merahDisetujui?: boolean;
}

export interface HasilLembur {
  jam: number;
  ditolakAlasan?: string;
}

// Whole 15-minute blocks only: 18:07–20:00 counts as 1.75 jam.
export function hitungJamLembur(mulai: string, selesai: string): number {
  const keMenit = (v: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
    if (!m) return null;
    const jam = Number(m[1]);
    const menit = Number(m[2]);
    if (jam > 23 || menit > 59) return null;
    return jam * 60 + menit;
  };
  const a = keMenit(mulai);
  const b = keMenit(selesai);
  if (a === null || b === null || b <= a) return 0;
  return Math.floor((b - a) / 15) / 4;
}

export function validasiLembur(masuk: MasukLembur, pengaturan?: PengaturanPayroll): HasilLembur {
  const maks = pengaturan?.maksLemburJamHari ?? 4;
  const jam = hitungJamLembur(masuk.mulai, masuk.selesai);
  if (jam <= 0) return { jam, ditolakAlasan: 'Jam selesai harus setelah jam mulai (format JJ:MM).' };
  if (jam > maks) return { jam, ditolakAlasan: `Maks lembur ${maks} jam per hari; pengajuan ini ${jam} jam.` };
  if (!masuk.praSetuju) return { jam, ditolakAlasan: 'Lembur butuh persetujuan awal kepala divisi dulu.' };
  const eligible = (pengaturan?.jabatanEligible ?? []).map((j) => j.toLowerCase());
  if (eligible.length > 0 && !eligible.includes(masuk.jabatan.trim().toLowerCase())) {
    return { jam, ditolakAlasan: `Jabatan "${masuk.jabatan.trim() || '–'}" tidak eligible lembur.` };
  }
  if (masuk.tanggalMerah && !masuk.merahDisetujui) {
    return { jam, ditolakAlasan: 'Tanggal merah butuh flag persetujuan khusus dari HR.' };
  }
  return { jam };
}

// Cut-off gate: dates after cutOffTanggal belong to next month's run.
export function bulanRunLembur(tanggalISO: string, cutOffTanggal: number): string {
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

export type StatusLembur = 'menunggu-kepala' | 'menunggu-hr' | 'disetujui' | 'ditolak';

export interface PengajuanLembur {
  id: string;
  antreanId: string;
  tanggal: string;
  mulai: string;
  selesai: string;
  jam: number;
  alasan: string;
  jabatan: string;
  oleh: string;
  status: StatusLembur;
  tanggalMerah: boolean;
  /** HR memberi dispensasi khusus sehingga tanggal merah boleh disetujui. */
  merahDisetujui: boolean;
  dibuat: string;
  idempotencyKey: string;
  bulan: string;
}

const KUNCI_LEMBUR = 'hris_lembur_v1';

/** Pesan quota ramah-UI: setiap tulis() localStorage melempar ini. */
export const PESAN_QUOTA = 'Penyimpanan lokal penuh — perubahan tidak tersimpan. Hapus data lama atau pakai peramban lain lalu coba lagi.';

function bacaLembur(): { items: PengajuanLembur[]; kunci: Record<string, string> } {
  try {
    const mentah = localStorage.getItem(KUNCI_LEMBUR);
    if (!mentah) return { items: [], kunci: {} };
    const o = JSON.parse(mentah) as Partial<{ items: PengajuanLembur[]; kunci: Record<string, string> }>;
    const items = (Array.isArray(o.items) ? o.items : []).map((i) => ({
      ...i,
      tanggalMerah: (i as PengajuanLembur).tanggalMerah === true,
      merahDisetujui: (i as PengajuanLembur).merahDisetujui === true,
    }));
    return {
      items,
      kunci: typeof o.kunci === 'object' && o.kunci !== null ? o.kunci : {},
    };
  } catch {
    return { items: [], kunci: {} };
  }
}

function tulisLembur(v: { items: PengajuanLembur[]; kunci: Record<string, string> }): void {
  try {
    localStorage.setItem(KUNCI_LEMBUR, JSON.stringify(v));
  } catch {
    throw new Error(PESAN_QUOTA);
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
// the button-disabled state alone): praSetuju comes from the crew checkbox
// and tanggalMerah from the calendar lookup at submit time.
export function ajukanLembur(
  masuk: Omit<MasukLembur, 'praSetuju'> & { tanggal: string; alasan: string; praSetuju?: boolean; merahDisetujui?: boolean },
  pengaturan: PengaturanPayroll,
  opsi?: { idempotencyKey?: string },
): PengajuanLembur {
  const kunci = opsi?.idempotencyKey ?? kunciIdempotenBaru();
  const b = bacaLembur();
  const adaId = b.kunci[kunci];
  const ada = adaId ? b.items.find((i) => i.id === adaId) : undefined;
  if (ada) return { ...ada };

  const { jam, ditolakAlasan } = validasiLembur(
    { ...masuk, praSetuju: masuk.praSetuju ?? false, merahDisetujui: masuk.merahDisetujui ?? false },
    pengaturan,
  );
  if (ditolakAlasan) throw new Error(ditolakAlasan);
  if (masuk.alasan.trim() === '') throw new Error('Alasan lembur tidak boleh kosong.');

  const bulan = bulanRunLembur(masuk.tanggal, pengaturan.cutOffTanggal);
  const antre: AntreanItem = tambahAntrean(bulan, 'lembur', { idempotencyKey: kunci });
  const item: PengajuanLembur = {
    id: ulidBaru(),
    antreanId: antre.id,
    tanggal: masuk.tanggal,
    mulai: masuk.mulai,
    selesai: masuk.selesai,
    jam,
    alasan: masuk.alasan.trim(),
    jabatan: masuk.jabatan.trim(),
    oleh: namaPengaju(),
    status: 'menunggu-kepala',
    tanggalMerah: masuk.tanggalMerah ?? false,
    merahDisetujui: masuk.merahDisetujui ?? false,
    dibuat: new Date().toISOString(),
    idempotencyKey: kunci,
    bulan,
  };
  b.items = [...b.items, item];
  b.kunci[kunci] = item.id;
  tulisLembur(b);
  return { ...item };
}

export function daftarLembur(): PengajuanLembur[] {
  return bacaLembur().items.map((i) => ({ ...i }));
}

export function antreanLemburAktif(): number {
  return daftarAntrean().filter((a) => a.jenis === 'lembur').length;
}

// Two-stage approval: kepala moves menunggu-kepala → menunggu-hr, HR settles
// it. A settled item leaves the payroll queue so the month can lock.
// Re-validation: a red date without the HR dispensation flag can never be
// approved at either stage (the calendar may have changed since submit).
export function putuskanLembur(id: string, setuju: boolean, tahap: 'kepala' | 'hr'): PengajuanLembur {
  const b = bacaLembur();
  const item = b.items.find((i) => i.id === id);
  if (!item) throw new Error('Pengajuan lembur tidak ditemukan.');
  if (setuju && item.tanggalMerah && !item.merahDisetujui) {
    throw new Error('Tanggal merah butuh flag persetujuan khusus dari HR.');
  }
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
  tulisLembur(b);
  return { ...item };
}

export function akumulasiJamLembur(): number {
  return daftarLembur()
    .filter((i) => i.status !== 'ditolak')
    .reduce((a, i) => a + i.jam, 0);
}

// Overtime-leave expiry: only approved hours earned within the last
// `berlakuBulan` run months (counting the reference month) stay usable, so
// the crew screen shows "kedaluwarsa" instead of hoarding old hours.
function bulanKeAngka(bulan: string): number | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(bulan);
  if (!m) return null;
  return Number(m[1]) * 12 + Number(m[2]);
}

export function jamLemburAktif(
  items: Pick<PengajuanLembur, 'bulan' | 'jam' | 'status'>[],
  berlakuBulan: number,
  bulanAcuan: string,
): number {
  const acuan = bulanKeAngka(bulanAcuan);
  if (acuan === null || !(berlakuBulan >= 1)) return 0;
  return items
    .filter((i) => i.status !== 'ditolak')
    .filter((i) => {
      const b = bulanKeAngka(i.bulan);
      return b !== null && b <= acuan && acuan - b < Math.floor(berlakuBulan);
    })
    .reduce((a, i) => a + i.jam, 0);
}

// HR manual flag: marks a proposal date as red (national holiday) or not.
// Clearing the red flag also clears the dispensation; granting the red flag
// never implies the dispensation — HR ticks it explicitly. The store keeps
// the crew's own words untouched; only the flags change.
export function tandaiMerah(id: string, merah: boolean, disetujui?: boolean): PengajuanLembur {
  const b = bacaLembur();
  const item = b.items.find((i) => i.id === id);
  if (!item) throw new Error('Pengajuan lembur tidak ditemukan.');
  item.tanggalMerah = merah;
  if (!merah) {
    item.merahDisetujui = false;
  } else if (typeof disetujui === 'boolean') {
    item.merahDisetujui = disetujui;
  }
  tulisLembur(b);
  return { ...item };
}
