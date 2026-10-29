// Leave codes are born only from approved requests, never typed into the
// roster by hand. Guards (editor, palette, drag, copy) share this list so a
// new locked code cannot slip through a stray regex.
export const KODE_CUTI_TERKUNCI = ['CUTI', 'IZIN', 'LAIN'] as const;

export function isKodeCutiTerkunci(kode: string): boolean {
  return (KODE_CUTI_TERKUNCI as readonly string[]).includes(kode.toUpperCase());
}

// A leave-backed cell: a locked code, or an OFF cell carrying a PH note
// ("PH <tgl>") written by the approval flow.
export function isSelCutiTerlindungi(sel?: { t: string; n: string } | null): boolean {
  if (!sel) return false;
  if (isKodeCutiTerkunci(sel.t)) return true;
  return sel.t.toUpperCase() === 'OFF' && /^PH\b/i.test(sel.n.trim());
}
