// Locked-salary snapshot reader (Task 7): the crew slip and the cost report
// both read the frozen by-crew snapshot Task 6 wrote, falling back to the
// run's own snapshot when the by-crew copy is empty. No salary figure lives
// here — only the envelope around the engine numbers.

import { daftarKlaim } from '../klaim/aturan';
import { daftarLembur } from '../lembur/aturan';
import type { SlipHitung } from '../payroll/hitung';
import { ambilRun, daftarStrukturId } from './simpan';

// One frozen row: identity + money together, keyed by kru so the locked
// view never depends on row order (mirrors PayrollRun's local shape).
export interface BarisBeku {
  nama: string;
  bank: string;
  rekening: string;
  slip: SlipHitung;
  // Local crew id at lock time (written by the run screen since Task 7):
  // lets the slip/report match the row even when the server user_id differs
  // from the id HR typed into the structure. Absent on older snapshots.
  userId?: string;
}

export interface BarisTerkunci extends BarisBeku {
  kru: string;
  // True when rebuilt positionally from run.snapshot instead of the by-crew
  // copy: the crew set matched exactly, but the row pairing is not the
  // frozen source of truth, so screens must say so.
  takTerverifikasi?: boolean;
}

// Normalised display-name comparison: case/space-insensitive so a server
// `nama` still matches the name HR typed into the structure.
export function normalNama(v: string): string {
  return v.trim().toLowerCase().replace(/\s+/g, ' ');
}

// Bonus rides outside the engine (kasbon/bonus phase): a snapshot may carry
// one, the engine never does.
export function bonusSlip(slip: SlipHitung): number {
  const bonus = (slip as unknown as { bonus?: number }).bonus;
  return typeof bonus === 'number' && Number.isFinite(bonus) ? bonus : 0;
}

export const KUNCI_SNAPSHOT = 'hris_payroll_snapshot_v1';

export function bacaBeku(bulan: string): Record<string, BarisBeku> {
  try {
    const semua = JSON.parse(localStorage.getItem(KUNCI_SNAPSHOT) ?? '{}') as Record<string, Record<string, BarisBeku>>;
    const isi = semua[bulan];
    if (typeof isi !== 'object' || isi === null) return {};
    return Object.fromEntries(
      Object.entries(isi).filter(([, b]) => typeof b === 'object' && b !== null && typeof (b as BarisBeku).slip === 'object'),
    ) as Record<string, BarisBeku>;
  } catch {
    return {};
  }
}

// Crew id order Task 6 drafts in: the fallback aligns run.snapshot rows to
// it so a missing by-crew copy still resolves the right slip per crew.
function urutanKru(bulan: string): string[] {
  const lemburOk = daftarLembur().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  const klaimOk = daftarKlaim().filter((i) => i.bulan === bulan && i.status === 'disetujui');
  return [...new Set([...daftarStrukturId(), ...lemburOk.map((i) => i.oleh), ...klaimOk.map((i) => i.oleh)])].sort();
}

// Frozen rows for a month: by-crew snapshot first, run.snapshot fallback
// (follow-up Task 6). The fallback is positional, so it only runs when the
// live crew set matches the frozen row count exactly — otherwise it refuses
// (returns []) rather than risk showing A's slip to B. Fallback rows carry
// takTerverifikasi so screens must say so.
export function barisTerkunci(bulan: string): BarisTerkunci[] {
  const beku = bacaBeku(bulan);
  const kunci = Object.keys(beku);
  if (kunci.length > 0) {
    return kunci.sort().flatMap((kru) => {
      const b = beku[kru];
      return b === undefined ? [] : [{ kru, ...b }];
    });
  }
  const run = ambilRun(bulan);
  if (!run || run.terkunci !== true || !run.snapshot || run.snapshot.length === 0) return [];
  const urutan = urutanKru(bulan);
  if (run.snapshot.length !== urutan.length) return [];
  return run.snapshot.flatMap((slip, i) => {
    const kru = urutan[i];
    return kru === undefined ? [] : [{ kru, nama: kru, bank: '', rekening: '', slip, takTerverifikasi: true as const }];
  });
}

// One crew's own locked slip: exact key first, then the stored userId, then
// the display name (raw, then normalised) — so a server user_id that differs
// from the locally typed structure id still resolves to the right row.
export function cariBaris(bulan: string, kandidat: string[]): BarisTerkunci | null {
  const baris = barisTerkunci(bulan);
  const bersih = kandidat.filter((k) => typeof k === 'string' && k !== '');
  for (const k of bersih) {
    const ketemu = baris.find((b) => b.kru === k);
    if (ketemu) return ketemu;
  }
  for (const k of bersih) {
    const ketemu = baris.find((b) => b.userId !== undefined && b.userId !== '' && b.userId === k);
    if (ketemu) return ketemu;
  }
  for (const k of bersih) {
    const nk = normalNama(k);
    const ketemu = baris.find((b) => b.nama === k || normalNama(b.nama) === nk || normalNama(b.kru) === nk);
    if (ketemu) return ketemu;
  }
  return null;
}

// One crew's own locked slip, or null before the month locks.
export function slipSaya(bulan: string, kru: string): BarisTerkunci | null {
  return cariBaris(bulan, [kru]);
}
