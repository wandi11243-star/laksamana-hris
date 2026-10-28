// Contract between the Organisasi page (chart, person panel, superior
// change: Claude) and the Divisi and Jabatan panels (Codex). The page owns
// the focus; panels fetch their own data with the shared query keys below
// and call `berubah` after a write so the chart reloads.

/** What the right panel shows and what the chart highlights. */
export type Fokus =
  | { jenis: 'orang'; userId: string }
  | { jenis: 'divisi'; divisiId: number }
  | { jenis: 'jabatan'; jabatanId: number; nama: string }
  | null;

/** Query keys shared with the rest of Kelola (Karyawan, Roster read the same lists).
 * `divisiRingkas` hits the same endpoint/shape as `divisi` — the `-ringkas`
 * suffix only scopes the cache entry for the lightweight list usage, it is
 * not a distinct backend type. */
export const KUNCI = {
  struktur: ['kelola-struktur'],
  divisi: ['kelola-divisi'],
  divisiRingkas: ['kelola-divisi-ringkas'],
  jabatan: ['kelola-jabatan'],
} as const;

/** Left column, top: every Divisi with member count and heads. Click focuses it. */
export interface PropsDaftarDivisi {
  terpilih: number | null;
  pilih: (divisiId: number | null) => void;
  /** Called after any write (add/edit/heads/move/delete). */
  berubah: () => void;
}

/** Right panel for one Divisi: details, edit, heads, move members, delete when empty. */
export interface PropsDetailDivisi {
  divisiId: number;
  tutup: () => void;
  berubah: () => void;
  /** Focus a person of this Divisi on the chart (member list click). */
  pilihOrang: (userId: string) => void;
}

/** Left column, bottom: the level ladder (6 at the top) with job chips and head counts. */
export interface PropsTanggaJabatan {
  terpilih: number | null;
  pilih: (jabatan: { id: number; nama: string } | null) => void;
  berubah: () => void;
}

/** Right panel for one Jabatan (and its level): edit, delete when unused, level edit. */
export interface PropsDetailJabatan {
  jabatanId: number;
  tutup: () => void;
  berubah: () => void;
}
