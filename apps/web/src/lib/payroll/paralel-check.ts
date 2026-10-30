// Parallel verification against Talenta: compare our locked run's THP with
// the Talenta CSV export row by row. A row passes when the absolute gap is
// strictly below Rp 100 — rounding dust only, never a formula difference.
// Pure functions only; the run screen owns file picking and rendering.

export const BATAS_SELISIH = 100;

export interface BarisParalel {
  kunci: string;
  talenta: number;
  hris: number;
}

export interface HasilBaris extends BarisParalel {
  selisih: number;
  lolos: boolean;
  /** Explicit gap report: 'tanpa-run' = Talenta row has no run match,
   *  'tanpa-talenta' = run crew missing from the Talenta CSV. Either fails
   *  the whole check so nobody passes silently. */
  hilang?: 'tanpa-run' | 'tanpa-talenta';
}

// Single pair check: dummy Rp 3jt vs Rp 3jt passes with zero gap.
export function bandingParalel(talenta: number, hris: number, batas: number = BATAS_SELISIH): boolean {
  if (!Number.isFinite(talenta) || !Number.isFinite(hris) || !Number.isFinite(batas)) return false;
  return Math.abs(Math.round(talenta) - Math.round(hris)) < batas;
}

// Whole-run check: every crew row must pass, and an empty input never
// passes (a silent empty CSV must not read as "all match").
export function bandingDaftar(baris: BarisParalel[], batas: number = BATAS_SELISIH): { hasil: HasilBaris[]; lolosSemua: boolean } {
  const hasil = baris.map((b) => {
    const selisih = Math.abs(Math.round(b.talenta) - Math.round(b.hris));
    return { ...b, selisih, lolos: selisih < batas };
  });
  return { hasil, lolosSemua: hasil.length > 0 && hasil.every((h) => h.lolos) };
}

export interface BarisCsv {
  nama: string;
  thp: number;
}

// Minimal CSV reader for the Talenta export: comma delimiter, two columns
// (nama, thp), first line skipped when it looks like a header (contains
// "nama"). Quoted cells and dot thousand-separators tolerated. Limits (see
// docs/paralel-talenta.md): semicolon (Excel-ID) files must be re-saved with
// commas first; amounts must be whole rupiah (a decimal comma would glue the
// decimals onto the integer); rows without a readable amount are skipped.
export function uraiCsvTalenta(isi: string): BarisCsv[] {
  const keluar: BarisCsv[] = [];
  const baris = isi.split(/\r?\n/).map((b) => b.trim()).filter((b) => b !== '');
  const mulai = baris.length > 0 && /nama/i.test(baris[0] ?? '') ? 1 : 0;
  for (const b of baris.slice(mulai)) {
    const sel = b.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? [];
    const nama = (sel[0] ?? '').replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim();
    const mentah = (sel[1] ?? '').replace(/,$/, '').replace(/^"|"$/g, '');
    if (nama === '' || mentah.trim() === '') continue;
    const thp = Number(mentah.replace(/[^0-9-]/g, ''));
    if (!Number.isFinite(thp)) continue;
    keluar.push({ nama, thp });
  }
  return keluar;
}

function normalNama(nama: string): string {
  return nama.trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');
}

// Match both directions by normalized name, then reuse the per-row check.
// Talenta rows without a run match fail with hris = 0; run crew missing
// from the CSV fail explicitly as 'tanpa-talenta' rows — a short CSV must
// never read as "all match".
export function bandingCsv(
  csvTalenta: string,
  run: Array<{ nama: string; thp: number }>,
  batas: number = BATAS_SELISIH,
): { hasil: HasilBaris[]; lolosSemua: boolean } {
  const peta = new Map(run.map((r) => [normalNama(r.nama), Math.round(r.thp)]));
  const talenta = uraiCsvTalenta(csvTalenta);
  const pasangan: BarisParalel[] = talenta.map((t) => ({
    kunci: t.nama,
    talenta: t.thp,
    hris: peta.get(normalNama(t.nama)) ?? 0,
  }));
  const { hasil } = bandingDaftar(pasangan, batas);
  const bertanda: HasilBaris[] = hasil.map((h) =>
    h.hris === 0 && !peta.has(normalNama(h.kunci)) ? { ...h, hilang: 'tanpa-run' as const } : h,
  );
  const adaTalenta = new Set(talenta.map((t) => normalNama(t.nama)));
  for (const r of run) {
    if (adaTalenta.has(normalNama(r.nama))) continue;
    const thp = Math.round(r.thp);
    bertanda.push({ kunci: r.nama, talenta: 0, hris: thp, selisih: Math.abs(thp), lolos: false, hilang: 'tanpa-talenta' });
  }
  return { hasil: bertanda, lolosSemua: bertanda.length > 0 && bertanda.every((h) => h.lolos) };
}
