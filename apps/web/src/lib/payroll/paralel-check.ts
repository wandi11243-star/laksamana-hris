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
    // A cell without any digit (English header, "n/a") is not an amount.
    if (nama === '' || !/\d/.test(mentah)) continue;
    const thp = Number(mentah.replace(/[^0-9-]/g, ''));
    if (!Number.isFinite(thp)) continue;
    keluar.push({ nama, thp });
  }
  return keluar;
}

export interface PeriksaCsv {
  baris: BarisCsv[];
  /** Non-empty lines after the header that gave no readable amount. */
  dilewati: number;
  kosong: boolean;
  /** Nothing readable and the file uses ';': an Excel-ID export. */
  titikKoma: boolean;
}

// Parse plus the diagnostics the screen needs to explain a bad file.
export function periksaCsv(isi: string): PeriksaCsv {
  const baris = uraiCsvTalenta(isi);
  const lines = isi.split(/\r?\n/).map((b) => b.trim()).filter((b) => b !== '');
  const mulai = lines.length > 0 && /nama/i.test(lines[0] ?? '') ? 1 : 0;
  return {
    baris,
    dilewati: Math.max(0, lines.length - mulai - baris.length),
    kosong: lines.length === 0,
    titikKoma: baris.length === 0 && isi.includes(';'),
  };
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

export type StatusParalel = 'cocok' | 'selisih' | 'tanpa-run' | 'tanpa-talenta';

export function statusBaris(h: HasilBaris): StatusParalel {
  if (h.hilang) return h.hilang;
  return h.lolos ? 'cocok' : 'selisih';
}

export interface RingkasParalel {
  cocok: number;
  selisih: number;
  tanpaRun: number;
  tanpaTalenta: number;
}

export function ringkasBanding(hasil: HasilBaris[]): RingkasParalel {
  const r: RingkasParalel = { cocok: 0, selisih: 0, tanpaRun: 0, tanpaTalenta: 0 };
  for (const h of hasil) {
    const st = statusBaris(h);
    if (st === 'cocok') r.cocok += 1;
    else if (st === 'selisih') r.selisih += 1;
    else if (st === 'tanpa-run') r.tanpaRun += 1;
    else r.tanpaTalenta += 1;
  }
  return r;
}

// Names that normalise to the same key on either side. bandingCsv matches by
// name, so these collapse into one pairing and the screen must say so.
export function cariNamaKembar(csv: BarisCsv[], run: Array<{ nama: string }>): string[] {
  const hitung = (daftar: Array<{ nama: string }>) => {
    const m = new Map<string, { nama: string; n: number }>();
    for (const d of daftar) {
      const k = normalNama(d.nama);
      const ada = m.get(k);
      if (ada) ada.n += 1;
      else m.set(k, { nama: d.nama, n: 1 });
    }
    return [...m.values()].filter((x) => x.n > 1).map((x) => x.nama);
  };
  return [...new Set([...hitung(csv), ...hitung(run)])];
}

const LABEL_STATUS: Record<StatusParalel, string> = {
  cocok: 'Cocok',
  selisih: 'Selisih',
  'tanpa-run': 'Hanya di Talenta',
  'tanpa-talenta': 'Hanya di run',
};

export function labelStatusParalel(st: StatusParalel): string {
  return LABEL_STATUS[st];
}

// Spreadsheet apps run cells starting with = + - @ as formulas; a quote
// prefix keeps a crafted name inert when the result is opened.
function selCsv(v: string): string {
  const aman = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(aman) ? `"${aman.replace(/"/g, '""')}"` : aman;
}

/** The comparison as comma CSV, built in memory for a client-side download. */
export function buatCsvHasil(hasil: HasilBaris[]): string {
  const kepala = 'nama,thp_hris,thp_talenta,selisih,status';
  const isi = hasil.map((h) => {
    const st = statusBaris(h);
    const hris = st === 'tanpa-run' ? '' : String(h.hris);
    const talenta = st === 'tanpa-talenta' ? '' : String(h.talenta);
    return [selCsv(h.kunci), hris, talenta, String(h.selisih), selCsv(LABEL_STATUS[st])].join(',');
  });
  return [kepala, ...isi].join('\n');
}
