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
}

export interface BarisTerkunci extends BarisBeku {
  kru: string;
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
// (follow-up Task 6). Empty when the month was never locked.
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
  return run.snapshot.map((slip, i) => {
    const kru = urutan[i] ?? `kru-${i + 1}`;
    return { kru, nama: kru, bank: '', rekening: '', slip };
  });
}

// One crew's own locked slip, or null before the month locks.
export function slipSaya(bulan: string, kru: string): BarisTerkunci | null {
  return barisTerkunci(bulan).find((b) => b.kru === kru) ?? null;
}
