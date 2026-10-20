import type { RosterSel } from '@laksamana/api';

// Pure roster batch builders (ADR-0012 J6-J8, issue #28): stage edits
// locally, then diff against the server baseline into one PUT body.
// Deleting a cell the server never had sends nothing for it.

export interface SelRoster {
  t: string;
  m: string;
  s: string;
  n: string;
}

export type BaselineRoster = Map<string, SelRoster>;
export type StagedRoster = Map<string, SelRoster | null>;

export function kunciSel(u: string, d: string): string {
  return `${u}|${d}`;
}

export function petaBaseline(sel: RosterSel[]): BaselineRoster {
  const peta = new Map<string, SelRoster>();
  for (const c of sel) peta.set(kunciSel(c.u, c.d), { t: c.t, m: c.m, s: c.s, n: c.n });
  return peta;
}

function sama(a: SelRoster, b: SelRoster): boolean {
  return a.t === b.t && a.m === b.m && a.s === b.s && a.n === b.n;
}

export interface BatchRoster {
  isi: Array<{ u: string; d: string; t: string; m: string; s: string; n: string }>;
  hapus: Array<{ u: string; d: string }>;
}

export function susunBatch(baseline: BaselineRoster, staged: StagedRoster): BatchRoster {
  const isi: BatchRoster['isi'] = [];
  const hapus: BatchRoster['hapus'] = [];
  for (const [kunci, nilai] of staged) {
    const pisah = kunci.indexOf('|');
    const u = kunci.slice(0, pisah);
    const d = kunci.slice(pisah + 1);
    const awal = baseline.get(kunci);
    if (nilai === null) {
      // Clearing only counts when the server actually has the cell.
      if (awal !== undefined) hapus.push({ u, d });
      continue;
    }
    if (awal === undefined || !sama(awal, nilai)) isi.push({ u, d, ...nilai });
  }
  return { isi, hapus };
}

// Month days in week chunks of 7 from day 1 for the phone pager.
export function bagiMinggu(hari: string[]): string[][] {
  const keluar: string[][] = [];
  for (let i = 0; i < hari.length; i += 7) keluar.push(hari.slice(i, i + 7));
  return keluar;
}
