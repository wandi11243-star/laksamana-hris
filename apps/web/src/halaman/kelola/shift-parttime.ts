// Named hour presets of the Jadwal Parttime (DW setting `jam`). They are the
// quick-pick buttons of every add-shift form; a shift is only a name and hours.

export interface ShiftParttime {
  n: string;
  m: string;
  s: string;
}

export const MAKS_SHIFT_PARTTIME = 20;
const JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Reads the stored list defensively: an old or odd blob never breaks the page. */
export function bacaShiftParttime(v: unknown): ShiftParttime[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((x) => {
    if (typeof x !== 'object' || x === null) return [];
    const { n, m, s } = x as Record<string, unknown>;
    return typeof n === 'string' && typeof m === 'string' && typeof s === 'string' ? [{ n, m, s }] : [];
  });
}

/** Error sentence for a draft shift, or '' when it can be saved. `indeks` is the row being edited (-1 = new). */
export function galatShiftParttime(daftar: ShiftParttime[], draf: ShiftParttime, indeks: number): string {
  const nama = draf.n.trim();
  if (nama === '') return 'Isi nama shift.';
  if (nama.length > 20) return 'Nama shift paling panjang 20 huruf.';
  if (!JAM.test(draf.m) || !JAM.test(draf.s)) return 'Isi jam mulai dan jam selesai.';
  if (draf.m === draf.s) return 'Jam mulai dan jam selesai tidak boleh sama.';
  if (daftar.some((x, i) => i !== indeks && x.n.trim().toLowerCase() === nama.toLowerCase())) return 'Sudah ada shift dengan nama itu.';
  if (indeks < 0 && daftar.length >= MAKS_SHIFT_PARTTIME) return `Paling banyak ${MAKS_SHIFT_PARTTIME} shift.`;
  return '';
}

/** "16:00" and "23:00" as "16.00–23.00"; an end before the start crosses midnight. */
export function jamShiftParttime(s: ShiftParttime): string {
  const t = (j: string) => j.replace(':', '.');
  return `${t(s.m)}–${t(s.s)}${s.s < s.m ? ' (lewat tengah malam)' : ''}`;
}
