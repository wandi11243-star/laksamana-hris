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

// Minimal CSV reader for the Talenta export: first line may be a header
// (nama/thp), quoted cells supported, thousand separators tolerated.
export function uraiCsvTalenta(isi: string): BarisCsv[] {
  const keluar: BarisCsv[] = [];
  const baris = isi.split(/\r?\n/).map((b) => b.trim()).filter((b) => b !== '');
  const mulai = baris.length > 0 && /nama/i.test(baris[0] ?? '') ? 1 : 0;
  for (const b of baris.slice(mulai)) {
    const sel = b.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? [];
    const nama = (sel[0] ?? '').replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim();
    const angka = (sel[1] ?? '').replace(/,$/, '').replace(/^"|"$/g, '').replace(/[^0-9-]/g, '');
    if (nama === '') continue;
    const thp = Number(angka);
    if (!Number.isFinite(thp)) continue;
    keluar.push({ nama, thp });
  }
  return keluar;
}

function normalNama(nama: string): string {
  return nama.trim().toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');
}

// Match Talenta rows to our run rows by normalized name, then reuse the
// per-row check. Talenta rows without a run match are reported as gagal
// with hris = 0 so nothing silently drops out.
export function bandingCsv(
  csvTalenta: string,
  run: Array<{ nama: string; thp: number }>,
  batas: number = BATAS_SELISIH,
): { hasil: HasilBaris[]; lolosSemua: boolean } {
  const peta = new Map(run.map((r) => [normalNama(r.nama), Math.round(r.thp)]));
  return bandingDaftar(
    uraiCsvTalenta(csvTalenta).map((t) => ({
      kunci: t.nama,
      talenta: t.thp,
      hris: peta.get(normalNama(t.nama)) ?? 0,
    })),
    batas,
  );
}
