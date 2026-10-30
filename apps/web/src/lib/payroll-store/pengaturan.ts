// Payroll settings: every business number lives here, never hardcoded in
// the engine or the UI. Task 1+ receives `PengaturanPayroll` as an argument
// and must not import its own constants. Stored versioned in localStorage;
// a corrupt or foreign-version payload falls back to defaults instead of
// breaking the settings screen.

export type Pembulatan = 'ratusan' | 'ribu' | 'tanpa';

export type KategoriKlaim = 'bbm' | 'parkir' | 'atk' | 'medis' | 'dinas';
/** Short alias used by the brief's `Record<Kategori, number>`. */
export type Kategori = KategoriKlaim;

export type FormatFileBank = 'csv' | 'xlsx';

/** Where payroll reads/writes: this device (default) or the HRIS API. */
export type SumberDataPayroll = 'lokal' | 'server';

export interface DendaProbation {
  aktif: boolean;
  /** Rupiah charged per late arrival, probation crew only. */
  telatPerKejadian: number;
  /** Rupiah charged per unexcused absence day, probation crew only. */
  alpaPerHari: number;
}

export interface BarisTer {
  kategori: 'A' | 'B' | 'C';
  /** Monthly gross ceiling for this row; the highest row applies above it. */
  penghasilanSampai: number;
  tarifPersen: number;
}

export interface TabelTerTahun {
  tahun: number;
  baris: BarisTer[];
}

export interface TabelBpjsTahun {
  tahun: number;
  kesehatanPersenKaryawan: number;
  kesehatanPersenPerusahaan: number;
  batasUpahKesehatan: number;
  jhtPersenKaryawan: number;
  jhtPersenPerusahaan: number;
  jpPersenKaryawan: number;
  jpPersenPerusahaan: number;
  batasUpahJp: number;
  jkkPersenPerusahaan: number;
  jkmPersenPerusahaan: number;
}

export interface PengaturanPayroll {
  tarifLemburJam: number;
  maksLemburJamHari: number;
  pembagiJam: number;
  overtimeLeaveJam: number;
  /** Months an earned overtime-leave day stays usable. */
  overtimeLeaveBerlakuBulan: number;
  cutOffTanggal: number;
  pembulatan: Pembulatan;
  thrHMinus: number;
  bankUtama: string;
  formatFileBank: FormatFileBank;
  /** 'lokal' keeps everything on this device; 'server' talks to the HRIS API. */
  sumberData: SumberDataPayroll;
  plafonKlaim: Record<KategoriKlaim, number>;
  dendaProbation: DendaProbation;
  jabatanEligible: string[];
  terPerTahun: TabelTerTahun[];
  bpjsPerTahun: TabelBpjsTahun[];
}

export interface JejakAuditPengaturan {
  oleh: string;
  kapan: string;
  aksi: string;
  /** Changed fields this save, e.g. `cutOffTanggal: 25 → 27`. Empty when nothing changed. */
  ubah: string[];
}

const KUNCI = 'hris_payroll_pengaturan_v1';
const VERSI = 1;
const KUNCI_NAMA = 'hris_nama';

export const BATAS_AUDIT_PENGATURAN = 100;

export const PESAN_QUOTA_PENGATURAN = 'Penyimpanan lokal penuh — perubahan tidak tersimpan. Hapus data lama atau pakai peramban lain lalu coba lagi.';

// Starter rows only: HR/finance must verify TER brackets and BPJS caps
// against the current regulation with their consultant before a real run.
// Parkir follows the questionnaire example (Rp 200.000/month); a plafon of
// 0 means "not set yet", not "claims are free".
export const pengaturanBawaan: PengaturanPayroll = {
  tarifLemburJam: 10000,
  maksLemburJamHari: 4,
  pembagiJam: 173,
  overtimeLeaveJam: 10,
  overtimeLeaveBerlakuBulan: 3,
  cutOffTanggal: 25,
  pembulatan: 'ratusan',
  thrHMinus: 7,
  bankUtama: 'BCA',
  formatFileBank: 'csv',
  sumberData: 'lokal',
  plafonKlaim: { bbm: 0, parkir: 200000, atk: 0, medis: 0, dinas: 0 },
  dendaProbation: { aktif: true, telatPerKejadian: 0, alpaPerHari: 0 },
  jabatanEligible: [],
  terPerTahun: [
    {
      tahun: 2026,
      baris: [
        { kategori: 'A', penghasilanSampai: 5400000, tarifPersen: 0 },
        { kategori: 'B', penghasilanSampai: 5650000, tarifPersen: 0 },
        { kategori: 'C', penghasilanSampai: 5950000, tarifPersen: 0 },
      ],
    },
  ],
  bpjsPerTahun: [
    {
      tahun: 2026,
      kesehatanPersenKaryawan: 1,
      kesehatanPersenPerusahaan: 4,
      batasUpahKesehatan: 12000000,
      jhtPersenKaryawan: 2,
      jhtPersenPerusahaan: 3.7,
      jpPersenKaryawan: 1,
      jpPersenPerusahaan: 2,
      batasUpahJp: 10547400,
      jkkPersenPerusahaan: 0.24,
      jkmPersenPerusahaan: 0.3,
    },
  ],
};

interface Bungkus {
  versi: number;
  pengaturan: PengaturanPayroll;
  audit: JejakAuditPengaturan[];
}

function salin<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function angka(v: unknown, bawaan: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : bawaan;
}

/** Rupiah amounts: never negative, non-numbers fall back. */
function rupiah(v: unknown, bawaan: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : bawaan;
}

/** Percentages: clamped to 0–100, non-numbers fall back. */
function persen(v: unknown, bawaan: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : bawaan;
}

/** Cut-off day: whole days 1–31 only, anything else falls back to 25. */
function cutOff(v: unknown): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 31
    ? v
    : pengaturanBawaan.cutOffTanggal;
}

function teks(v: unknown, bawaan: string): string {
  return typeof v === 'string' && v !== '' ? v : bawaan;
}

/** One TER row: unknown kategori or non-number cells are dropped (null),
 *  out-of-range numbers are normalized (floor at 0, tarif capped 0–100). */
function barisTerAman(b: unknown): BarisTer | null {
  if (typeof b !== 'object' || b === null) return null;
  const r = b as Partial<BarisTer>;
  if (r.kategori !== 'A' && r.kategori !== 'B' && r.kategori !== 'C') return null;
  if (typeof r.penghasilanSampai !== 'number' || !Number.isFinite(r.penghasilanSampai)) return null;
  if (typeof r.tarifPersen !== 'number' || !Number.isFinite(r.tarifPersen)) return null;
  return {
    kategori: r.kategori,
    penghasilanSampai: Math.max(0, r.penghasilanSampai),
    tarifPersen: Math.min(100, Math.max(0, r.tarifPersen)),
  };
}

/** One TER year table: dropped when the year is invalid or no valid row survives. */
function tabelTerAman(t: unknown): TabelTerTahun | null {
  if (typeof t !== 'object' || t === null) return null;
  const r = t as Partial<TabelTerTahun>;
  if (typeof r.tahun !== 'number' || !Number.isInteger(r.tahun) || r.tahun < 2000 || r.tahun > 2100) return null;
  if (!Array.isArray(r.baris)) return null;
  const baris = r.baris.map(barisTerAman).filter((b): b is BarisTer => b !== null);
  if (baris.length === 0) return null;
  return { tahun: r.tahun, baris };
}

/** One BPJS year row: dropped on a bad year, per-field fallback otherwise. */
function tabelBpjsAman(t: unknown, d: TabelBpjsTahun): TabelBpjsTahun | null {
  if (typeof t !== 'object' || t === null) return null;
  const r = t as Partial<TabelBpjsTahun>;
  if (typeof r.tahun !== 'number' || !Number.isInteger(r.tahun) || r.tahun < 2000 || r.tahun > 2100) return null;
  return {
    tahun: r.tahun,
    kesehatanPersenKaryawan: persen(r.kesehatanPersenKaryawan, d.kesehatanPersenKaryawan),
    kesehatanPersenPerusahaan: persen(r.kesehatanPersenPerusahaan, d.kesehatanPersenPerusahaan),
    batasUpahKesehatan: rupiah(r.batasUpahKesehatan, d.batasUpahKesehatan),
    jhtPersenKaryawan: persen(r.jhtPersenKaryawan, d.jhtPersenKaryawan),
    jhtPersenPerusahaan: persen(r.jhtPersenPerusahaan, d.jhtPersenPerusahaan),
    jpPersenKaryawan: persen(r.jpPersenKaryawan, d.jpPersenKaryawan),
    jpPersenPerusahaan: persen(r.jpPersenPerusahaan, d.jpPersenPerusahaan),
    batasUpahJp: rupiah(r.batasUpahJp, d.batasUpahJp),
    jkkPersenPerusahaan: persen(r.jkkPersenPerusahaan, d.jkkPersenPerusahaan),
    jkmPersenPerusahaan: persen(r.jkmPersenPerusahaan, d.jkmPersenPerusahaan),
  };
}

// Merge a stored payload over defaults field by field, so a payload from
// an older build (missing newer keys) still yields a complete settings
// object instead of undefined numbers in the engine.
function gabung(mentah: unknown): PengaturanPayroll {
  const d = pengaturanBawaan;
  if (typeof mentah !== 'object' || mentah === null) return salin(d);
  const m = mentah as Partial<PengaturanPayroll>;
  const plafon = (typeof m.plafonKlaim === 'object' && m.plafonKlaim !== null ? m.plafonKlaim : {}) as Partial<
    Record<KategoriKlaim, number>
  >;
  const denda = (typeof m.dendaProbation === 'object' && m.dendaProbation !== null ? m.dendaProbation : {}) as Partial<DendaProbation>;
  const dfltTer = salin(d.terPerTahun);
  const ter = Array.isArray(m.terPerTahun)
    ? m.terPerTahun.map(tabelTerAman).filter((t): t is TabelTerTahun => t !== null)
    : dfltTer;
  const dfltBpjs = salin(d.bpjsPerTahun);
  const dfltBpjsTahun = dfltBpjs[0] as TabelBpjsTahun;
  const bpjs = Array.isArray(m.bpjsPerTahun)
    ? m.bpjsPerTahun.map((t) => tabelBpjsAman(t, dfltBpjsTahun)).filter((t): t is TabelBpjsTahun => t !== null)
    : dfltBpjs;
  return {
    tarifLemburJam: rupiah(m.tarifLemburJam, d.tarifLemburJam),
    maksLemburJamHari: angka(m.maksLemburJamHari, d.maksLemburJamHari),
    pembagiJam: angka(m.pembagiJam, d.pembagiJam),
    overtimeLeaveJam: angka(m.overtimeLeaveJam, d.overtimeLeaveJam),
    overtimeLeaveBerlakuBulan: angka(m.overtimeLeaveBerlakuBulan, d.overtimeLeaveBerlakuBulan),
    cutOffTanggal: cutOff(m.cutOffTanggal),
    pembulatan: m.pembulatan === 'ribu' || m.pembulatan === 'tanpa' ? m.pembulatan : 'ratusan',
    thrHMinus: angka(m.thrHMinus, d.thrHMinus),
    bankUtama: teks(m.bankUtama, d.bankUtama),
    formatFileBank: m.formatFileBank === 'xlsx' ? 'xlsx' : 'csv',
    // Unknown or missing values fall back to 'lokal' so the app keeps
    // working offline instead of pointing at a server nobody configured.
    sumberData: m.sumberData === 'server' ? 'server' : 'lokal',
    plafonKlaim: {
      bbm: rupiah(plafon.bbm, d.plafonKlaim.bbm),
      parkir: rupiah(plafon.parkir, d.plafonKlaim.parkir),
      atk: rupiah(plafon.atk, d.plafonKlaim.atk),
      medis: rupiah(plafon.medis, d.plafonKlaim.medis),
      dinas: rupiah(plafon.dinas, d.plafonKlaim.dinas),
    },
    dendaProbation: {
      aktif: typeof denda.aktif === 'boolean' ? denda.aktif : d.dendaProbation.aktif,
      telatPerKejadian: rupiah(denda.telatPerKejadian, d.dendaProbation.telatPerKejadian),
      alpaPerHari: rupiah(denda.alpaPerHari, d.dendaProbation.alpaPerHari),
    },
    jabatanEligible: Array.isArray(m.jabatanEligible)
      ? m.jabatanEligible.filter((j): j is string => typeof j === 'string')
      : [...d.jabatanEligible],
    terPerTahun: ter.length > 0 ? ter : dfltTer,
    bpjsPerTahun: bpjs.length > 0 ? bpjs : dfltBpjs,
  };
}

function jejakAman(j: unknown): JejakAuditPengaturan {
  if (typeof j !== 'object' || j === null) return { oleh: 'HR', kapan: '', aksi: 'simpan', ubah: [] };
  const r = j as Partial<JejakAuditPengaturan>;
  return {
    oleh: typeof r.oleh === 'string' ? r.oleh : 'HR',
    kapan: typeof r.kapan === 'string' ? r.kapan : '',
    aksi: typeof r.aksi === 'string' ? r.aksi : 'simpan',
    ubah: Array.isArray(r.ubah) ? r.ubah.filter((u): u is string => typeof u === 'string') : [],
  };
}

function bacaBungkus(): Bungkus {
  try {
    const mentah = localStorage.getItem(KUNCI);
    if (!mentah) return { versi: VERSI, pengaturan: salin(pengaturanBawaan), audit: [] };
    const o = JSON.parse(mentah) as Partial<Bungkus>;
    if (o.versi !== VERSI) return { versi: VERSI, pengaturan: salin(pengaturanBawaan), audit: [] };
    return {
      versi: VERSI,
      pengaturan: gabung(o.pengaturan),
      audit: Array.isArray(o.audit) ? o.audit.map(jejakAman) : [],
    };
  } catch {
    return { versi: VERSI, pengaturan: salin(pengaturanBawaan), audit: [] };
  }
}

export function getPengaturan(): PengaturanPayroll {
  return salin(bacaBungkus().pengaturan);
}

export function getAuditPengaturan(): JejakAuditPengaturan[] {
  return salin(bacaBungkus().audit);
}

// Single validation gate for every save: the form calls this and shows the
// first message, so no caller can persist an out-of-range number. NaN fails
// every `>=` check, which also rejects half-typed inputs.
export function validasiPengaturan(p: PengaturanPayroll): string[] {
  const galat: string[] = [];
  if (!Number.isInteger(p.cutOffTanggal) || p.cutOffTanggal < 1 || p.cutOffTanggal > 31) {
    galat.push('Tanggal cut-off harus bilangan bulat 1–31.');
  }
  if (!(p.tarifLemburJam >= 0)) galat.push('Tarif lembur per jam tidak boleh negatif.');
  if (!(p.maksLemburJamHari >= 1)) galat.push('Maks lembur per hari minimal 1 jam.');
  if (!(p.pembagiJam >= 1)) galat.push('Pembagi per jam minimal 1.');
  if (!(p.overtimeLeaveJam >= 1)) galat.push('Ambang overtime-leave minimal 1 jam.');
  if (!(p.overtimeLeaveBerlakuBulan >= 1)) galat.push('Masa berlaku overtime-leave minimal 1 bulan.');
  if (!(p.thrHMinus >= 0 && p.thrHMinus <= 30)) galat.push('H- THR harus 0–30 hari.');
  if (!((Object.keys(p.plafonKlaim) as KategoriKlaim[]).every((k) => p.plafonKlaim[k] >= 0))) {
    galat.push('Plafon klaim tidak boleh negatif.');
  }
  if (!(p.dendaProbation.telatPerKejadian >= 0 && p.dendaProbation.alpaPerHari >= 0)) {
    galat.push('Denda probation tidak boleh negatif.');
  }
  for (const t of p.terPerTahun) {
    if (!Number.isInteger(t.tahun) || t.tahun < 2000 || t.tahun > 2100) {
      galat.push('Tabel TER: tahun harus 2000–2100.');
      break;
    }
  }
  if (!p.terPerTahun.every((t) => t.baris.every((b) => b.penghasilanSampai >= 0))) {
    galat.push('Tabel TER: batas penghasilan tidak boleh negatif.');
  }
  if (!p.terPerTahun.every((t) => t.baris.every((b) => b.tarifPersen >= 0 && b.tarifPersen <= 100))) {
    galat.push('Tabel TER: tarif harus 0–100%.');
  }
  for (const t of p.bpjsPerTahun) {
    if (!Number.isInteger(t.tahun) || t.tahun < 2000 || t.tahun > 2100) {
      galat.push('Tabel BPJS: tahun harus 2000–2100.');
      break;
    }
  }
  const persenBpjs = (t: TabelBpjsTahun): number[] => [
    t.kesehatanPersenKaryawan,
    t.kesehatanPersenPerusahaan,
    t.jhtPersenKaryawan,
    t.jhtPersenPerusahaan,
    t.jpPersenKaryawan,
    t.jpPersenPerusahaan,
    t.jkkPersenPerusahaan,
    t.jkmPersenPerusahaan,
  ];
  if (!p.bpjsPerTahun.every((t) => persenBpjs(t).every((x) => x >= 0 && x <= 100))) {
    galat.push('Tabel BPJS: persen harus 0–100%.');
  }
  if (!p.bpjsPerTahun.every((t) => t.batasUpahKesehatan >= 0 && t.batasUpahJp >= 0)) {
    galat.push('Tabel BPJS: batas upah tidak boleh negatif.');
  }
  return galat;
}

function nilaiTampil(v: unknown): string {
  return typeof v === 'string' ? (v === '' ? '∅' : v) : JSON.stringify(v);
}

// Per-field diff for the audit trail (settings hold aggregate rates only,
// never per-person salaries). Tables collapse to a year count so the entry
// stays one line.
function bedaPengaturan(lama: PengaturanPayroll, baru: PengaturanPayroll): string[] {
  const ubah: string[] = [];
  const banding = (nama: string, a: unknown, b: unknown) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) ubah.push(`${nama}: ${nilaiTampil(a)} → ${nilaiTampil(b)}`);
  };
  banding('tarifLemburJam', lama.tarifLemburJam, baru.tarifLemburJam);
  banding('maksLemburJamHari', lama.maksLemburJamHari, baru.maksLemburJamHari);
  banding('pembagiJam', lama.pembagiJam, baru.pembagiJam);
  banding('overtimeLeaveJam', lama.overtimeLeaveJam, baru.overtimeLeaveJam);
  banding('overtimeLeaveBerlakuBulan', lama.overtimeLeaveBerlakuBulan, baru.overtimeLeaveBerlakuBulan);
  banding('cutOffTanggal', lama.cutOffTanggal, baru.cutOffTanggal);
  banding('pembulatan', lama.pembulatan, baru.pembulatan);
  banding('thrHMinus', lama.thrHMinus, baru.thrHMinus);
  banding('bankUtama', lama.bankUtama, baru.bankUtama);
  banding('formatFileBank', lama.formatFileBank, baru.formatFileBank);
  banding('sumberData', lama.sumberData, baru.sumberData);
  (Object.keys(lama.plafonKlaim) as KategoriKlaim[]).forEach((k) =>
    banding(`plafonKlaim.${k}`, lama.plafonKlaim[k], baru.plafonKlaim[k]),
  );
  banding('dendaProbation.aktif', lama.dendaProbation.aktif, baru.dendaProbation.aktif);
  banding('dendaProbation.telatPerKejadian', lama.dendaProbation.telatPerKejadian, baru.dendaProbation.telatPerKejadian);
  banding('dendaProbation.alpaPerHari', lama.dendaProbation.alpaPerHari, baru.dendaProbation.alpaPerHari);
  banding('jabatanEligible', lama.jabatanEligible.join(','), baru.jabatanEligible.join(','));
  if (JSON.stringify(lama.terPerTahun) !== JSON.stringify(baru.terPerTahun)) {
    ubah.push(`terPerTahun: ${lama.terPerTahun.length} → ${baru.terPerTahun.length} tahun`);
  }
  if (JSON.stringify(lama.bpjsPerTahun) !== JSON.stringify(baru.bpjsPerTahun)) {
    ubah.push(`bpjsPerTahun: ${lama.bpjsPerTahun.length} → ${baru.bpjsPerTahun.length} tahun`);
  }
  return ubah.slice(0, 20);
}

export function simpanPengaturan(p: PengaturanPayroll): void {
  const lama = bacaBungkus();
  const baru = gabung(p);
  const oleh = (() => {
    try {
      return localStorage.getItem(KUNCI_NAMA) || 'HR';
    } catch {
      return 'HR';
    }
  })();
  const bungkus: Bungkus = {
    versi: VERSI,
    pengaturan: baru,
    audit: [...lama.audit, { oleh, kapan: new Date().toISOString(), aksi: 'simpan', ubah: bedaPengaturan(lama.pengaturan, baru) }].slice(
      -BATAS_AUDIT_PENGATURAN,
    ),
  };
  try {
    localStorage.setItem(KUNCI, JSON.stringify(bungkus));
  } catch {
    throw new Error(PESAN_QUOTA_PENGATURAN);
  }
}
