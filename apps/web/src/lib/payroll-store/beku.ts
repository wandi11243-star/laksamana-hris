// Locked-salary snapshot reader (Task 7): the crew slip and the cost report
// both read ONLY the frozen by-crew snapshot Task 6 wrote. There is no
// positional run.snapshot fallback: without the by-crew copy the crew set
// cannot be verified, and a same-length different-member set would show A's
// slip to B. No salary figure lives here — only the envelope around the
// engine numbers.

import type { SlipHitung } from '../payroll/hitung';

// One frozen row: identity + money together, keyed by kru so the locked
// view never depends on row order (mirrors PayrollRun's local shape).
// NOTE: the local store has no server source — the lock screen only knows
// the crew id HR typed. There is deliberately NO userId field: claiming a
// server user_id we never received would be a false guarantee. Identity
// matching below is match-by-nama (exact raw first, normalised only when
// unique); a name collision resolves to NOBODY, never to someone's slip.
export interface BarisBeku {
  nama: string;
  bank: string;
  rekening: string;
  slip: SlipHitung;
}

export interface BarisTerkunci extends BarisBeku {
  kru: string;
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

/** Pesan quota ramah-UI, sama dengan store payroll. */
export const PESAN_QUOTA_BEKU = 'Penyimpanan lokal penuh — perubahan tidak tersimpan. Hapus data lama atau pakai peramban lain lalu coba lagi.';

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

// Frozen rows for a month: the by-crew snapshot only. Empty when the month
// was never locked OR when the by-crew copy is gone — both cases render
// "Belum ada slip", never a positional guess.
export function barisTerkunci(bulan: string): BarisTerkunci[] {
  const beku = bacaBeku(bulan);
  const kunci = Object.keys(beku);
  if (kunci.length > 0) {
    return kunci.sort().flatMap((kru) => {
      const b = beku[kru];
      return b === undefined ? [] : [{ kru, ...b }];
    });
  }
  return [];
}

// One crew's own locked slip: exact key first, then the exact raw display
// name, then the normalised name — each name step only when it matches
// EXACTLY ONE row. A collision (two rows, same name) returns null: nobody
// gets a slip rather than somebody getting someone else's.
export function cariBaris(bulan: string, kandidat: string[]): BarisTerkunci | null {
  const baris = barisTerkunci(bulan);
  const bersih = [...new Set(kandidat.filter((k) => typeof k === 'string' && k !== ''))];
  for (const k of bersih) {
    const ketemu = baris.find((b) => b.kru === k);
    if (ketemu) return ketemu;
  }
  for (const k of bersih) {
    const cocok = baris.filter((b) => b.nama === k);
    if (cocok.length > 1) return null;
    const [satu] = cocok;
    if (cocok.length === 1 && satu !== undefined) return satu;
  }
  for (const k of bersih) {
    const nk = normalNama(k);
    const cocok = baris.filter((b) => normalNama(b.nama) === nk || normalNama(b.kru) === nk);
    if (cocok.length > 1) return null;
    const [satu] = cocok;
    if (cocok.length === 1 && satu !== undefined) return satu;
  }
  return null;
}

// One crew's own locked slip, or null before the month locks.
export function slipSaya(bulan: string, kru: string): BarisTerkunci | null {
  return cariBaris(bulan, [kru]);
}

// Single write path for the frozen snapshot (satu-satunya sumber tulis —
// PayrollRun and tests import from here, never implement their own).
export function simpanBeku(bulan: string, baris: Record<string, BarisBeku>): void {
  let semua: Record<string, Record<string, BarisBeku>>;
  try {
    semua = JSON.parse(localStorage.getItem(KUNCI_SNAPSHOT) ?? '{}') as Record<string, Record<string, BarisBeku>>;
  } catch {
    semua = {};
  }
  semua[bulan] = baris;
  try {
    localStorage.setItem(KUNCI_SNAPSHOT, JSON.stringify(semua));
  } catch {
    throw new Error(PESAN_QUOTA_BEKU);
  }
}

// Legacy aliases: older call-sites read `bacaSnapshot`; they resolve here so
// the snapshot keeps exactly one implementation.
export const bacaSnapshot = bacaBeku;
