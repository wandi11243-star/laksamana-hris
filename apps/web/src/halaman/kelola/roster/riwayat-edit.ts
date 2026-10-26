import type { SelRoster, StagedRoster } from '../roster-batch';

// Staged roster edits with undo/redo. Every snapshot is a whole staged
// map, so one bulk action (brush stroke, copy, pattern) is one undo step.
export interface PerubahanRoster {
  lalu: StagedRoster[];
  kini: StagedRoster;
  depan: StagedRoster[];
}

export type AksiRiwayat =
  /** `buang` unstages cells; `lanjutan` extends the previous step (one brush stroke). */
  | { tipe: 'apply'; sel: Array<[string, SelRoster | null]>; buang?: string[]; lanjutan?: boolean }
  | { tipe: 'undo' }
  | { tipe: 'redo' }
  | { tipe: 'reset' };

export const riwayatAwal: PerubahanRoster = { lalu: [], kini: new Map(), depan: [] };

export function reduksiRiwayat(state: PerubahanRoster, aksi: AksiRiwayat): PerubahanRoster {
  if (aksi.tipe === 'reset') return riwayatAwal;
  if (aksi.tipe === 'undo') {
    if (state.lalu.length === 0) return state;
    return { lalu: state.lalu.slice(0, -1), kini: state.lalu[state.lalu.length - 1]!, depan: [new Map(state.kini), ...state.depan] };
  }
  if (aksi.tipe === 'redo') {
    if (state.depan.length === 0) return state;
    return { lalu: [...state.lalu, new Map(state.kini)], kini: state.depan[0]!, depan: state.depan.slice(1) };
  }
  const buang = (aksi.buang ?? []).filter((key) => state.kini.has(key));
  if (aksi.sel.length === 0 && buang.length === 0) return state;
  const next = new Map(state.kini);
  for (const key of buang) next.delete(key);
  for (const [key, value] of aksi.sel) next.set(key, value == null ? null : { ...value });
  return { lalu: aksi.lanjutan ? state.lalu : [...state.lalu, new Map(state.kini)], kini: next, depan: [] };
}
