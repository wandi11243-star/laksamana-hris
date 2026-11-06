// Payroll settings: every business number lives on the server (versioned in
// /hris/payroll/pengaturan) and reaches the engine as an argument. This module
// holds the shape, a defensive merge over starter values, and form validation.

export type Pembulatan = 'ratusan' | 'ribu' | 'tanpa';

export type KategoriKlaim = 'bbm' | 'parkir' | 'atk' | 'medis' | 'dinas';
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

export type JenisHariDibayar = 'cuti' | 'ph' | 'izin_dibayar';

export interface KomponenGajiAtur {
  kode: string;
  nama: string;
  aktif: boolean;
  dibayarSaat: JenisHariDibayar[];
}

export interface PengaturanPayroll {
  tarifLemburJam: number;
  maksLemburJamHari: number;
  pembagiJam: number;
  overtimeLeaveJam: number;
  /** Months an earned overtime-leave day stays usable. */
  overtimeLeaveBerlakuBulan: number;
  /** Standard working month: joiners and leavers are paid against it. */
  hariKerjaSebulan: number;
  pembulatan: Pembulatan;
  thrHMinus: number;
  bankUtama: string;
  /** Banks HR offers on the salary structure form. */
  daftarBank: string[];
  plafonKlaim: Record<KategoriKlaim, number>;
  dendaProbation: DendaProbation;
  /** Off: no tax allowance or PPh on any slip; the TER tables are ignored. */
  pajakAktif: boolean;
  /** Off: no employee or employer BPJS on any slip; the tables are ignored. */
  bpjsAktif: boolean;
  jabatanEligible: string[];
  terPerTahun: TabelTerTahun[];
  bpjsPerTahun: TabelBpjsTahun[];
  komponenGaji?: KomponenGajiAtur[];
}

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
  hariKerjaSebulan: 26,
  pembulatan: 'ratusan',
  thrHMinus: 7,
  bankUtama: 'BCA',
  daftarBank: ['BCA', 'BRI', 'Mandiri', 'BNI'],
  plafonKlaim: { bbm: 0, parkir: 200000, atk: 0, medis: 0, dinas: 0 },
  dendaProbation: { aktif: true, telatPerKejadian: 0, alpaPerHari: 0 },
  pajakAktif: false,
  bpjsAktif: false,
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
  komponenGaji: [
    { kode: 'jabatan', nama: 'Tunjangan Jabatan', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'transport', nama: 'Tunjangan Transport', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'kehadiran', nama: 'Tunjangan Kehadiran', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'kesehatan', nama: 'TJ Kesehatan', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'project', nama: 'TJ Project', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
    { kode: 'kerajinan', nama: 'TJ Kerajinan', aktif: true, dibayarSaat: [] },
  ],
};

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

/** One allowance component catalog item: invalid code/name dropped, dibayarSaat sanitized. */
function komponenGajiAman(k: unknown): KomponenGajiAtur | null {
  if (typeof k !== 'object' || k === null) return null;
  const r = k as Record<string, unknown>;
  const kode = typeof r.kode === 'string' ? r.kode.trim().toLowerCase() : '';
  const nama = typeof r.nama === 'string' ? r.nama.trim() : '';
  if (!kode || !nama) return null;
  const aktif = r.aktif !== false;
  const dibayarRaw = Array.isArray(r.dibayarSaat)
    ? r.dibayarSaat
    : Array.isArray(r.dibayar_saat)
      ? r.dibayar_saat
      : [];
  const dibayarSaat = dibayarRaw.filter(
    (d): d is JenisHariDibayar => d === 'cuti' || d === 'ph' || d === 'izin_dibayar',
  );
  return { kode, nama, aktif, dibayarSaat };
}

// Merge a server payload over the starter values field by field, so a missing
// key or an empty table still yields a complete settings object instead of
// undefined numbers in the engine.
export function normalkanPengaturan(mentah: unknown): PengaturanPayroll {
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
  const dfltKomponen = salin(d.komponenGaji ?? []);
  const komponenGaji = Array.isArray(m.komponenGaji)
    ? m.komponenGaji.map(komponenGajiAman).filter((k): k is KomponenGajiAtur => k !== null)
    : dfltKomponen;
  return {
    tarifLemburJam: rupiah(m.tarifLemburJam, d.tarifLemburJam),
    maksLemburJamHari: angka(m.maksLemburJamHari, d.maksLemburJamHari),
    pembagiJam: angka(m.pembagiJam, d.pembagiJam),
    overtimeLeaveJam: angka(m.overtimeLeaveJam, d.overtimeLeaveJam),
    overtimeLeaveBerlakuBulan: angka(m.overtimeLeaveBerlakuBulan, d.overtimeLeaveBerlakuBulan),
    hariKerjaSebulan: angka(m.hariKerjaSebulan, d.hariKerjaSebulan),
    pembulatan: m.pembulatan === 'ribu' || m.pembulatan === 'tanpa' ? m.pembulatan : 'ratusan',
    pajakAktif: m.pajakAktif === true,
    bpjsAktif: m.bpjsAktif === true,
    thrHMinus: angka(m.thrHMinus, d.thrHMinus),
    bankUtama: teks(m.bankUtama, d.bankUtama),
    daftarBank: Array.isArray(m.daftarBank) && m.daftarBank.length > 0
      ? m.daftarBank.filter((b): b is string => typeof b === 'string' && b !== '')
      : [...d.daftarBank],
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
    komponenGaji: komponenGaji.length > 0 ? komponenGaji : dfltKomponen,
  };
}

// Single validation gate for every save: the form calls this and shows the
// first message, so no caller can persist an out-of-range number. NaN fails
// every `>=` check, which also rejects half-typed inputs.
export function validasiPengaturan(p: PengaturanPayroll): string[] {
  const galat: string[] = [];
  if (!(p.tarifLemburJam >= 0)) galat.push('Tarif lembur per jam tidak boleh negatif.');
  if (!(p.maksLemburJamHari >= 1)) galat.push('Maks lembur per hari minimal 1 jam.');
  if (!(p.pembagiJam >= 1)) galat.push('Pembagi per jam minimal 1.');
  if (!(p.hariKerjaSebulan >= 1 && p.hariKerjaSebulan <= 31)) galat.push('Hari kerja sebulan harus 1–31.');
  if (p.daftarBank.length === 0) galat.push('Isi minimal satu bank.');
  if (!(p.overtimeLeaveJam >= 1)) galat.push('Ambang overtime-leave minimal 1 jam.');
  if (!(p.overtimeLeaveBerlakuBulan >= 1)) galat.push('Masa berlaku overtime-leave minimal 1 bulan.');
  if (!(p.thrHMinus >= 0 && p.thrHMinus <= 30)) galat.push('H- THR harus 0–30 hari.');
  if (!((Object.keys(p.plafonKlaim) as KategoriKlaim[]).every((k) => p.plafonKlaim[k] >= 0))) {
    galat.push('Plafon klaim tidak boleh negatif.');
  }
  if (!(p.dendaProbation.telatPerKejadian >= 0 && p.dendaProbation.alpaPerHari >= 0)) {
    galat.push('Denda probation tidak boleh negatif.');
  }
  // A switched-off table is hidden on the form, so it must not block saving.
  if (p.pajakAktif) {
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
  }
  if (p.bpjsAktif) {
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
  }
  if (Array.isArray(p.komponenGaji)) {
    const kodeAda = new Set<string>();
    for (const k of p.komponenGaji) {
      if (!k.nama.trim()) {
        galat.push('Nama komponen gaji wajib diisi.');
        break;
      }
      if (!k.kode.trim()) {
        galat.push('Kode komponen gaji wajib diisi.');
        break;
      }
      if (k.kode === 'pokok' || k.kode === 'makan') {
        galat.push(`Komponen ${k.kode} tidak boleh didefinisikan di katalog.`);
        break;
      }
      if (kodeAda.has(k.kode)) {
        galat.push(`Kode komponen gaji duplikat: ${k.kode}.`);
        break;
      }
      kodeAda.add(k.kode);
    }
  }
  return galat;
}
