import { Graph, layout } from '@dagrejs/dagre';
import type { NodeStruktur } from '@laksamana/api';
import { susunPohon, type PohonNode } from '../pohon';

// Pure chart model for the Organisasi canvas: positions come from the
// superior data through dagre (top to bottom), never from where someone
// dropped a card, so the picture always equals the data. Folded branches
// drop out of the layout entirely.

export const LEBAR_KARTU = 232;
export const TINGGI_KARTU = 96;

export interface SimpulBagan {
  id: string;
  x: number;
  y: number;
  orang: PohonNode;
  /** Direct reports, counted before folding (the card's fold toggle shows it). */
  jumlahBawahan: number;
}

export interface GarisBagan {
  id: string;
  dari: string;
  ke: string;
}

export function tataLetak(semua: NodeStruktur[], tutup: ReadonlySet<string>): { simpul: SimpulBagan[]; garis: GarisBagan[] } {
  const hutan = susunPohon(semua);
  const g = new Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 32, ranksep: 64, marginx: 24, marginy: 24 });
  g.setDefaultEdgeLabel(() => ({}));
  const orang = new Map<string, PohonNode>();
  const garis: GarisBagan[] = [];
  const kunjungi = (n: PohonNode) => {
    orang.set(n.user_id, n);
    g.setNode(n.user_id, { width: LEBAR_KARTU, height: TINGGI_KARTU });
    if (tutup.has(n.user_id)) return;
    for (const a of n.anak) {
      kunjungi(a);
      g.setEdge(n.user_id, a.user_id);
      garis.push({ id: `${n.user_id}->${a.user_id}`, dari: n.user_id, ke: a.user_id });
    }
  };
  for (const akar of hutan) kunjungi(akar);
  layout(g);
  const simpul: SimpulBagan[] = [];
  for (const [id, o] of orang) {
    const p = g.node(id);
    // dagre gives centres; React Flow positions are top-left corners.
    simpul.push({ id, x: p.x - LEBAR_KARTU / 2, y: p.y - TINGGI_KARTU / 2, orang: o, jumlahBawahan: o.anak.length });
  }
  return { simpul, garis };
}

/** Everyone below `id` on the effective chart (not including `id`). */
export function turunan(semua: NodeStruktur[], id: string): Set<string> {
  const anak = new Map<string, string[]>();
  for (const n of semua) {
    if (n.atasan_user_id) anak.set(n.atasan_user_id, [...(anak.get(n.atasan_user_id) ?? []), n.user_id]);
  }
  const hasil = new Set<string>();
  const tumpuk = [...(anak.get(id) ?? [])];
  while (tumpuk.length > 0) {
    const x = tumpuk.pop()!;
    if (hasil.has(x) || x === id) continue;
    hasil.add(x);
    tumpuk.push(...(anak.get(x) ?? []));
  }
  return hasil;
}

/**
 * Why `targetId` cannot become the superior of `orangId`, or null when it
 * can. The server checks again on save; this only guides the drag.
 */
export function alasanTolak(semua: NodeStruktur[], orangId: string, targetId: string): string | null {
  const nama = (id: string) => semua.find((n) => n.user_id === id)?.nama ?? id;
  if (orangId === targetId) return 'Tidak bisa menjadi atasan diri sendiri.';
  if (!semua.some((n) => n.user_id === targetId)) return 'Atasan ini tidak aktif. Pilih karyawan aktif.';
  if (turunan(semua, orangId).has(targetId)) {
    return `Tidak bisa memilih ${nama(targetId)} karena berada di bawah ${nama(orangId)}.`;
  }
  if (semua.find((n) => n.user_id === orangId)?.atasan_user_id === targetId) {
    return `${nama(targetId)} sudah menjadi atasannya.`;
  }
  return null;
}

/** People a highlight focuses on: one Divisi, or everyone holding one Jabatan. */
export function sorotan(semua: NodeStruktur[], fokus: { divisiId?: number; jabatan?: string }): Set<string> | null {
  if (fokus.divisiId !== undefined) return new Set(semua.filter((n) => n.divisi_id === fokus.divisiId).map((n) => n.user_id));
  if (fokus.jabatan !== undefined) return new Set(semua.filter((n) => n.jabatan === fokus.jabatan).map((n) => n.user_id));
  return null;
}
