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
}

const KUNCI = 'hris_payroll_pengaturan_v1';
const VERSI = 1;
const KUNCI_NAMA = 'hris_nama';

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

function teks(v: unknown, bawaan: string): string {
  return typeof v === 'string' && v !== '' ? v : bawaan;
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
  return {
    tarifLemburJam: angka(m.tarifLemburJam, d.tarifLemburJam),
    maksLemburJamHari: angka(m.maksLemburJamHari, d.maksLemburJamHari),
    pembagiJam: angka(m.pembagiJam, d.pembagiJam),
    overtimeLeaveJam: angka(m.overtimeLeaveJam, d.overtimeLeaveJam),
    overtimeLeaveBerlakuBulan: angka(m.overtimeLeaveBerlakuBulan, d.overtimeLeaveBerlakuBulan),
    cutOffTanggal: angka(m.cutOffTanggal, d.cutOffTanggal),
    pembulatan: m.pembulatan === 'ribu' || m.pembulatan === 'tanpa' ? m.pembulatan : 'ratusan',
    thrHMinus: angka(m.thrHMinus, d.thrHMinus),
    bankUtama: teks(m.bankUtama, d.bankUtama),
    formatFileBank: m.formatFileBank === 'xlsx' ? 'xlsx' : 'csv',
    plafonKlaim: {
      bbm: angka(plafon.bbm, d.plafonKlaim.bbm),
      parkir: angka(plafon.parkir, d.plafonKlaim.parkir),
      atk: angka(plafon.atk, d.plafonKlaim.atk),
      medis: angka(plafon.medis, d.plafonKlaim.medis),
      dinas: angka(plafon.dinas, d.plafonKlaim.dinas),
    },
    dendaProbation: {
      aktif: typeof denda.aktif === 'boolean' ? denda.aktif : d.dendaProbation.aktif,
      telatPerKejadian: angka(denda.telatPerKejadian, d.dendaProbation.telatPerKejadian),
      alpaPerHari: angka(denda.alpaPerHari, d.dendaProbation.alpaPerHari),
    },
    jabatanEligible: Array.isArray(m.jabatanEligible)
      ? m.jabatanEligible.filter((j): j is string => typeof j === 'string')
      : [...d.jabatanEligible],
    terPerTahun: Array.isArray(m.terPerTahun) && m.terPerTahun.length > 0 ? salin(m.terPerTahun) : salin(d.terPerTahun),
    bpjsPerTahun:
      Array.isArray(m.bpjsPerTahun) && m.bpjsPerTahun.length > 0 ? salin(m.bpjsPerTahun) : salin(d.bpjsPerTahun),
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
      audit: Array.isArray(o.audit) ? o.audit : [],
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

export function simpanPengaturan(p: PengaturanPayroll): void {
  const lama = bacaBungkus();
  const oleh = (() => {
    try {
      return localStorage.getItem(KUNCI_NAMA) || 'HR';
    } catch {
      return 'HR';
    }
  })();
  const bungkus: Bungkus = {
    versi: VERSI,
    pengaturan: gabung(p),
    audit: [...lama.audit, { oleh, kapan: new Date().toISOString(), aksi: 'simpan' }],
  };
  localStorage.setItem(KUNCI, JSON.stringify(bungkus));
}
