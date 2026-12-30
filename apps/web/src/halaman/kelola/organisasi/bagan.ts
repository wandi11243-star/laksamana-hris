import { Graph, layout } from '@dagrejs/dagre';
import type { NodeStruktur } from '@laksamana/api';
import { susunPohon, type PohonNode } from '../pohon';

// Pure chart model for the Organisasi canvas: positions come from the
// superior data through dagre (top to bottom), never from where someone
// dropped a card, so the picture always equals the data. Folded branches
// drop out of the layout entirely.

export const LEBAR_KARTU = 232;
// The tallest card as rendered (Divisi chip plus fold button). Smaller than
// the real card, rows end up so close that the lines double back on themselves.
export const TINGGI_KARTU = 128;
export const MAKS_BARIS_TUMPUK = 6;
export const ID_AKAR_VIRTUAL = '__laksamana__';
/**
 * Leaves next to people who have reports stand in the same row as them when
 * there are this few; more than that are stacked in a block so the row stays
 * readable. A superior with only leaf reports always stacks them.
 */
export const MAKS_DAUN_SEJAJAR = 6;

/** Same Divisi side by side, then by level (highest first), then by name. */
function urutSaudara(xs: PohonNode[]): PohonNode[] {
  // People without a Divisi go last.
  return [...xs].sort((a, b) => Number(a.divisi == null) - Number(b.divisi == null)
    || (a.divisi ?? '').localeCompare(b.divisi ?? '', 'id')
    || b.level_urutan - a.level_urutan
    || a.nama.localeCompare(b.nama, 'id'));
}

export function cabangAwalTerlipat(semua: NodeStruktur[]): Set<string> {
  const jumlah = new Map<string, number>();
  for (const n of semua) if (n.atasan_user_id) jumlah.set(n.atasan_user_id, (jumlah.get(n.atasan_user_id) ?? 0) + 1);
  return new Set([...jumlah].filter(([id, banyak]) => id !== ID_AKAR_VIRTUAL && banyak > 8).map(([id]) => id));
}

const AWALAN_TIM = '__tim:';
/** Cards that stand for a group, not a person: never opened or dragged. */
export const simpulSemu = (id: string) => id === ID_AKAR_VIRTUAL || id.startsWith(AWALAN_TIM);

/**
 * Heads of one Divisi are equals, but the server hangs their automatic
 * members under the first of them. When a Divisi has several heads, move
 * those members under a shared team card and link every head to it. Someone
 * of the Divisi placed by hand under one of the heads is in the same team.
 * A peer of the heads (same Divisi, same superior, at least the lowest head's
 * level) is linked too, even when not registered as Kepala Divisi.
 * A Divisi with no head of its own (Cleaning Staff) joins the team of the head
 * its people are placed under.
 */
function timBersama(semua: NodeStruktur[]): { orang: NodeStruktur[]; tambahan: GarisBagan[] } {
  const perDivisi = new Map<number, NodeStruktur[]>();
  for (const n of semua) {
    if (n.kepala && n.divisi_id != null) perDivisi.set(n.divisi_id, [...(perDivisi.get(n.divisi_id) ?? []), n]);
  }
  let orang = semua;
  const tambahan: GarisBagan[] = [];
  for (const [divisiId, kepala] of perDivisi) {
    if (kepala.length < 2) continue;
    const ids = new Set(kepala.map((k) => k.user_id));
    const levelTerendah = Math.min(...kepala.map((k) => k.level_urutan));
    const tanpaKepala = (n: NodeStruktur) => n.divisi_id != null && !perDivisi.has(n.divisi_id)
      && !(levelTerendah > 0 && n.level_urutan >= levelTerendah);
    const anggota = new Set(orang.filter((n) => !n.kepala && ids.has(n.atasan_user_id ?? '')
      && (n.divisi_id === divisiId || tanpaKepala(n))));
    const utama = [...anggota][0]?.atasan_user_id;
    if (!utama) continue;
    const id = `${AWALAN_TIM}${divisiId}`;
    const contoh = kepala[0]!;
    orang = [...orang.map((n) => (anggota.has(n) ? { ...n, atasan_user_id: id } : n)), {
      user_id: id, nama: `Tim ${contoh.divisi ?? ''}`.trim(), jabatan: `${kepala.length} kepala`, level_urutan: 0,
      divisi_id: divisiId, divisi: contoh.divisi, atasan_user_id: utama, atasan_otomatis: false,
    }];
    const atasanKepala = new Set(kepala.map((k) => k.atasan_user_id));
    const setara = semua.filter((n) => !n.kepala && n.divisi_id === divisiId && levelTerendah > 0
      && n.level_urutan >= levelTerendah && atasanKepala.has(n.atasan_user_id));
    for (const k of [...kepala, ...setara]) if (k.user_id !== utama) tambahan.push({ id: `${k.user_id}->${id}`, dari: k.user_id, ke: id });
  }
  return { orang, tambahan };
}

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

type Bagan = { simpul: SimpulBagan[]; garis: GarisBagan[] };

const bertabrakan = (xs: SimpulBagan[]) => xs.some((a, i) => xs.slice(i + 1).some((b) =>
  Math.abs(a.x - b.x) < LEBAR_KARTU && Math.abs(a.y - b.y) < TINGGI_KARTU));

/**
 * A tall stack of leaves would push every later row down, so first let it
 * hang below its row. When that puts two cards on top of each other, reserve
 * the stack's full height instead.
 */
export function tataLetak(semua: NodeStruktur[], tutup: ReadonlySet<string>): Bagan {
  const rapat = susun(semua, tutup, true);
  return bertabrakan(rapat.simpul) ? susun(semua, tutup, false) : rapat;
}

function susun(semua: NodeStruktur[], tutup: ReadonlySet<string>, rapat: boolean): Bagan {
  const { orang: daftar, tambahan } = timBersama(semua);
  const hutan = susunPohon(daftar);
  const akarVirtual = hutan.length > 1;
  const virtual: PohonNode | null = akarVirtual ? {
    user_id: ID_AKAR_VIRTUAL, nama: 'Laksamana', jabatan: 'Organisasi', level_urutan: Number.MAX_SAFE_INTEGER,
    divisi_id: null, divisi: null, atasan_user_id: null, atasan_otomatis: false, anak: hutan,
  } : null;
  const g = new Graph();
  g.setGraph({ rankdir: 'TB', nodesep: 32, ranksep: 64, marginx: 24, marginy: 24 });
  g.setDefaultEdgeLabel(() => ({}));
  const orang = new Map<string, PohonNode>();
  const garis: GarisBagan[] = [];
  const kelompok = new Map<string, PohonNode[]>();
  const kunjungi = (n: PohonNode) => {
    orang.set(n.user_id, n);
    g.setNode(n.user_id, { width: LEBAR_KARTU, height: TINGGI_KARTU });
    if (tutup.has(n.user_id) && !n.anak.some((a) => a.user_id.startsWith(AWALAN_TIM))) return;
    // A leaf of a Divisi whose head stands in this row stays beside that head
    // instead of joining the stack; the superior's own Divisi may still stack.
    const divisiKepala = new Set(n.anak.filter((a) => a.kepala && a.divisi_id !== n.divisi_id).map((a) => a.divisi_id));
    const semuaDaun = n.anak.filter((a) => a.anak.length === 0 && !a.kepala && !a.user_id.startsWith(AWALAN_TIM)
      && (a.divisi_id == null || !divisiKepala.has(a.divisi_id)));
    const tumpuk = semuaDaun.length > MAKS_DAUN_SEJAJAR || semuaDaun.length === n.anak.length;
    const ditumpuk = new Set(semuaDaun);
    const daun = tumpuk ? urutSaudara(semuaDaun) : [];
    const lain = urutSaudara(tumpuk ? n.anak.filter((a) => !ditumpuk.has(a)) : n.anak);
    if (daun.length > 0) {
      const id = `__daun:${n.user_id}`;
      const kolom = Math.ceil(daun.length / MAKS_BARIS_TUMPUK);
      const baris = Math.min(daun.length, MAKS_BARIS_TUMPUK);
      g.setNode(id, { width: kolom * LEBAR_KARTU + (kolom - 1) * 16, height: rapat ? TINGGI_KARTU : baris * TINGGI_KARTU + (baris - 1) * 12 });
      g.setEdge(n.user_id, id);
      kelompok.set(id, daun);
      for (const a of daun) orang.set(a.user_id, a);
    }
    for (const a of lain) {
      kunjungi(a);
      g.setEdge(n.user_id, a.user_id);
      garis.push({ id: `${n.user_id}->${a.user_id}`, dari: n.user_id, ke: a.user_id });
    }
  };
  if (virtual) kunjungi(virtual);
  else for (const akar of hutan) kunjungi(akar);
  for (const t of tambahan) {
    if (!g.hasNode(t.dari) || !g.hasNode(t.ke)) continue;
    g.setEdge(t.dari, t.ke);
    garis.push(t);
  }
  layout(g);
  const simpul: SimpulBagan[] = [];
  for (const [id, o] of orang) {
    if (id === ID_AKAR_VIRTUAL || o.anak.length === 0 && [...kelompok.values()].some((xs) => xs.includes(o))) continue;
    const p = g.node(id);
    // dagre gives centres; React Flow positions are top-left corners.
    simpul.push({ id, x: p.x - LEBAR_KARTU / 2, y: p.y - TINGGI_KARTU / 2, orang: o, jumlahBawahan: o.anak.some((a) => a.user_id.startsWith(AWALAN_TIM)) ? 0 : o.anak.length });
  }
  for (const [groupId, daun] of kelompok) {
    const p = g.node(groupId);
    const kolom = Math.ceil(daun.length / MAKS_BARIS_TUMPUK);
    const lebar = kolom * LEBAR_KARTU + (kolom - 1) * 16;
    const kiri = p.x - lebar / 2;
    const tinggi = Math.min(daun.length, MAKS_BARIS_TUMPUK);
    const atas = p.y - (rapat ? TINGGI_KARTU : tinggi * TINGGI_KARTU + (tinggi - 1) * 12) / 2;
    const induk = groupId.slice('__daun:'.length);
    for (const [i, o] of daun.entries()) {
      const kolomIndex = Math.floor(i / MAKS_BARIS_TUMPUK);
      const baris = i % MAKS_BARIS_TUMPUK;
      simpul.push({ id: o.user_id, x: kiri + kolomIndex * (LEBAR_KARTU + 16), y: atas + baris * (TINGGI_KARTU + 12), orang: o, jumlahBawahan: 0 });
      // One line per column: the cards below read as a list, without
      // connectors weaving between them.
      if (baris === 0) garis.push({ id: `${induk}->${o.user_id}`, dari: induk, ke: o.user_id });
    }
  }
  if (virtual) {
    const p = g.node(ID_AKAR_VIRTUAL);
    // kunjungi(virtual) already drew the edges to every root.
    simpul.push({ id: ID_AKAR_VIRTUAL, x: p.x - LEBAR_KARTU / 2, y: p.y - TINGGI_KARTU / 2, orang: virtual, jumlahBawahan: semua.length });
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
  if (targetId === ID_AKAR_VIRTUAL) return 'Pilih orang sebagai atasan.';
  if (simpulSemu(targetId)) return 'Lepas di salah satu kepala tim ini.';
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
