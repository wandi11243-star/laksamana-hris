// Payroll store types: run lifecycle, lock snapshot, rapel carry, audit.
// Salary math lives in ../payroll/hitung (StrukturGaji, SlipHitung) and every
// business number in ./pengaturan (PengaturanPayroll) — this file declares no
// salary or rate of its own, only the envelope around them.

import type { SlipHitung, StrukturGaji } from '../payroll/hitung';

export type { SlipHitung, StrukturGaji };

export const KUNCI_PAYROLL = 'hris_payroll_v1';

/** Dummy-only fixture (Rp 3.000.000): tests and previews must never use a real salary. */
export const POKOK_DUMMY = 3000000;

export type StatusRun = 'draft' | 'terkunci';

// Audit entry: who did it, when, what, and the field diff (old → new).
export interface JejakAuditPayroll {
  oleh: string;
  kapan: string;
  aksi: string;
  /** Changed fields, e.g. `pokok: 3000000 → 3200000`. Empty when nothing changed. */
  ubah: string[];
}

// One monthly payroll run: draft while editable, immutable once locked.
export interface PayrollRun {
  id: string;
  bulan: string; // YYYY-MM
  status: StatusRun;
  terkunci: boolean;
  dibuat: string;
  /** Per-submit idempotency key (approval pattern): a repeated submit with
   *  the same key returns the stored outcome instead of duplicating work. */
  idempotencyKey: string;
  slips: SlipHitung[];
  dikunciOleh?: string;
  dikunciPada?: string;
  /** Deep copy of `slips` taken at lock time; history never mutates. */
  snapshot?: SlipHitung[];
}

// Pending approval item: a run cannot lock while its month still has one
// (UangMakan lock pattern).
export interface AntreanItem {
  id: string;
  bulan: string; // YYYY-MM
  jenis: string;
  dibuat: string;
  idempotencyKey: string;
}

// Correction carried from a locked prior run into the next month (rapel).
// History is never edited; the next draft absorbs the difference.
export interface Rapel {
  id: string;
  bulanBerikut: string; // YYYY-MM
  selisih: number;
  dibuat: string;
  idempotencyKey: string;
}

// Immutable receipt handed back by kunciRun.
export interface SnapshotTerkunci {
  runId: string;
  bulan: string;
  terkunci: true;
  slips: SlipHitung[];
  dikunciOleh: string;
  dikunciPada: string;
}

// Whole localStorage payload under KUNCI_PAYROLL.
export interface BungkusPayroll {
  versi: number;
  struktur: Record<string, StrukturGaji>;
  runs: Record<string, PayrollRun>;
  antrean: AntreanItem[];
  rapel: Rapel[];
  audit: JejakAuditPayroll[];
  /** Idempotency ledger: key → stored outcome of that submit. */
  kunci: Record<string, unknown>;
}
