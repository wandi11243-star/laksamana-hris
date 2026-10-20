import type { NodeStruktur } from '@laksamana/api';

// Pure org-chart builders (ADR-0012 E8, issue #25): flat API nodes become a
// forest ordered by level (descending) then name. Cycles break defensively:
// a node already on its own ancestor path becomes a root.

export interface PohonNode extends NodeStruktur {
  anak: PohonNode[];
}

function banding(a: PohonNode, b: PohonNode): number {
  if (a.level_urutan !== b.level_urutan) return b.level_urutan - a.level_urutan;
  return a.nama.localeCompare(b.nama, 'id');
}

export function susunPohon(semua: NodeStruktur[]): PohonNode[] {
  const peta = new Map<string, PohonNode>();
  for (const n of semua) peta.set(n.user_id, { ...n, anak: [] });
  const akar: PohonNode[] = [];
  for (const n of peta.values()) {
    const atasan = n.atasan_user_id;
    // Missing or dangling superiors (left, not a Karyawan) root the node,
    // mirroring the backend. Self-parenting roots it too.
    if (atasan == null || atasan === '' || atasan === n.user_id || !peta.has(atasan)) {
      akar.push(n);
      continue;
    }
    peta.get(atasan)?.anak.push(n);
  }
  // Detach cycles: anything unreachable from a root (a loop) joins the roots.
  const terjangkau = new Set<string>();
  const telusur = (n: PohonNode, jalur: Set<string>) => {
    if (jalur.has(n.user_id)) return;
    terjangkau.add(n.user_id);
    jalur.add(n.user_id);
    for (const a of n.anak) telusur(a, jalur);
    jalur.delete(n.user_id);
  };
  for (const a of akar) telusur(a, new Set());
  for (const n of peta.values()) {
    if (!terjangkau.has(n.user_id)) {
      // Remove it from its loop parent so it renders once, as a root.
      for (const m of peta.values()) m.anak = m.anak.filter((a) => a.user_id !== n.user_id);
      n.anak = n.anak.filter((a) => terjangkau.has(a.user_id));
      akar.push(n);
      telusur(n, new Set());
    }
  }
  const urut = (n: PohonNode, jalur: Set<string>) => {
    // Shared subtree guard: a node linked twice renders under its first
    // parent only, so a data glitch never duplicates a branch.
    n.anak = n.anak.filter((a) => !jalur.has(a.user_id));
    n.anak.sort(banding);
    jalur.add(n.user_id);
    for (const a of n.anak) urut(a, jalur);
    jalur.delete(n.user_id);
  };
  akar.sort(banding);
  for (const a of akar) urut(a, new Set());
  return akar;
}

// Nodes kept for a Divisi filter: matches plus their ancestor chain, so
// every kept node still hangs under a visible path.
export function saringDivisi(semua: NodeStruktur[], divisiId: string): Set<string> {
  if (divisiId === '') return new Set(semua.map((n) => n.user_id));
  const peta = new Map(semua.map((n) => [n.user_id, n]));
  const jaga = new Set<string>();
  for (const n of semua) {
    if (n.divisi_id == null || String(n.divisi_id) !== divisiId) continue;
    let jalan: string | null = n.user_id;
    const terlihat = new Set<string>();
    while (jalan != null && !jaga.has(jalan)) {
      const simpul = peta.get(jalan);
      if (!simpul) break;
      terlihat.add(jalan);
      const atas = simpul.atasan_user_id;
      jalan = atas != null && atas !== '' && atas !== jalan ? atas : null;
    }
    for (const id of terlihat) jaga.add(id);
  }
  return jaga;
}

// Nodes kept for a name search: matches plus their ancestor chain, so each
// hit shows with its path and the branch auto-expands to it.
export function saringCari(semua: NodeStruktur[], q: string): Set<string> {
  const cari = q.trim().toLowerCase();
  if (cari === '') return new Set(semua.map((n) => n.user_id));
  const peta = new Map(semua.map((n) => [n.user_id, n]));
  const jaga = new Set<string>();
  for (const n of semua) {
    if (!n.nama.toLowerCase().includes(cari)) continue;
    let jalan: string | null = n.user_id;
    while (jalan != null && !jaga.has(jalan)) {
      const simpul = peta.get(jalan);
      if (!simpul) break;
      jaga.add(jalan);
      const atas = simpul.atasan_user_id;
      jalan = atas != null && atas !== '' && atas !== jalan ? atas : null;
    }
  }
  return jaga;
}
