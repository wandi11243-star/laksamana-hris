// HRIS contract types (Indonesian UI domain, English comments).
// Source of truth: laksamana-api/docs/api/hris.md (verified against the
// B1–B6 services, Prompt 2). `generated.ts` (openapi-typescript output) is
// kept as a reference export; these aliases are the UI-facing shapes.

export type ArahKetukan = 'MASUK' | 'PULANG';
export type StatusKetukan = 'VALID' | 'MENUNGGU' | 'DITOLAK';
export type AlasanAntrean =
  | 'LUAR_AREA'
  | 'TANPA_SHIFT'
  | 'HARI_LIBUR'
  | 'LUAR_SHIFT'
  | 'WAJAH'
  | 'WAJAH_KOSONG'
  | 'TANPA_MASUK';

export interface ShiftHari {
  kode: string;
  mulai: string;
  selesai: string;
  lintas_hari: boolean;
  sumber: string;
  libur: number;
}

export interface LokasiAbsen {
  id: string;
  nama: string;
  lat: number;
  lng: number;
  radius: number;
  aktif: boolean;
}

/** Public projection of one punch (HrisAttendanceService::shape). */
export interface PunchItem {
  id: string;
  user_id: string;
  nama: string;
  divisi: string;
  tanggal_kerja: string;
  arah: ArahKetukan;
  waktu: number;
  jam: string;
  lokasi_id: string | null;
  jarak_m: number;
  dalam_area: boolean;
  shift_kode: string;
  shift_mulai: string;
  shift_selesai: string;
  lintas_hari: boolean;
  shift_sumber: string;
  dalam_shift: boolean;
  skor_wajah: number | null;
  wajah_ok: boolean;
  status: StatusKetukan;
  alasan_antrean: AlasanAntrean[];
  alasan_kru: string;
  diputus_oleh: string;
  diputus_at: number;
  nota: string;
  berubah: number;
  ada_foto: boolean;
  foto_url: string | null;
  // Punch coordinates for the HR queue mini map (P5). Absent on old
  // servers, so readers hide the map when they are missing.
  lat?: number;
  lng?: number;
  akurasi_m?: number;
  // A10-A26 fields: absent on old servers, so every reader must treat
  // them as optional at runtime even though the shape lists them.
  telat_menit?: number;
  pulang_awal?: boolean;
  kurang_menit?: number;
  target_menit?: number | null;
  durasi_menit?: number | null;
  curiga?: string[];
}

export interface Perhatian {
  kode: string;
  judul: string;
  pesan: string;
  layar: string;
  tingkat: 'info' | 'penting';
}

/** Punch-screen thresholds from me/today (missing on old servers). */
export interface AturanAbsen {
  akurasiMaks?: number;
  awalMenit?: number;
  pulangLewatMenit?: number;
  toleransiTelat?: number;
}

export interface TodayResponse {
  siapa: { id: string; nama: string };
  tgl: string;
  waktuServer: number;
  jam: string;
  shift: ShiftHari | null | false;
  masuk: PunchItem | null;
  pulang: PunchItem | null;
  wajahTerdaftar: boolean;
  // Stored descriptor count for the "Lengkapi wajah" card (W3). Missing on
  // old servers, so readers fall back to hiding the card.
  wajahJumlah?: number;
  lokasi: LokasiAbsen[];
  perhatian: Perhatian[];
  lingkup: string;
  // A10-A26 fields: absent on old servers, always read with fallbacks.
  aturan?: AturanAbsen;
  targetMenit?: number | null;
  bolehPulang?: string | null;
}

export interface PunchRequest {
  arah: ArahKetukan;
  lat: number;
  lng: number;
  akurasi: number;
  descriptor: number[];
  model: string;
  // Base64 JPEG (EXIF/GPS stripped on device), <= 5MB.
  foto: string;
  alasan?: string;
  // Signed face proof (S3); a valid proof replaces the client descriptor.
  buktiWajah?: string;
}

/** POST /hris/punches answers {duplikat, punch, wajahTerdaftar}. */
export interface PunchResult {
  duplikat: boolean;
  punch: PunchItem;
  wajahTerdaftar: boolean;
}

/** POST /hris/faces/me/cek answers {terdaftar, cocok}: no score, no write. */
export interface FaceCekResult {
  terdaftar: boolean;
  cocok: boolean;
}

/** POST /hris/faces/me/tambah answers {user_id, jumlah_descriptor} (W3). */
export interface FaceTambahResult {
  user_id: string;
  jumlah_descriptor: number;
}

/** One wajah_dicek audit row for HR (W5): score, verdict, model, no photo. */
export interface CekLogItem {
  waktu: number;
  skor: number | null;
  cocok: boolean;
  model: string;
}

/** Per-model check-score percentiles over 90 days of wajah_dicek (W6). */
export interface KalibrasiModel {
  n: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
}

export type KalibrasiResponse = Record<string, KalibrasiModel>;

/** durasiKerja setting: default minutes + per-person overrides by User id. */
export interface DurasiKerja {
  default?: number;
  orang?: Record<string, number>;
}

export interface PunchesResponse {
  dari: string;
  sampai: string;
  ketukan: PunchItem[];
}

export interface QueueItem extends PunchItem {}

export interface DecisionRequest {
  status: 'VALID' | 'DITOLAK';
  nota?: string;
  berubah: number;
}

export interface FaceRow {
  user_id: string;
  nama: string;
  model: string;
  consent_at: string;
  dibuat_oleh: string;
  ada_foto: boolean;
  version: number;
  // Served by new servers only (W5): photo count and failed checks in the
  // last 7 days. Missing on old servers, so readers default to hiding them.
  jumlah_descriptor?: number;
  gagal_cek_7h?: number;
}

export type HrisSettings = Record<string, unknown>;

// Leave / PH / requests (B2 surface)
export type JenisPengajuan = 'CUTI' | 'PH' | 'IZIN';
export type StatusPengajuan =
  | 'MENUNGGU'
  | 'MENUNGGU_HRD'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN';

export interface SaldoMe {
  PH: { saldo: number; hangus_dekat: Array<{ id: string; sisa: number; kedaluwarsa: string | null; tanggal: string }> };
  CUTI: { saldo: number; jatah_tahunan: number };
}

export interface SaldoRow {
  user_id: string;
  nama: string;
  PH: SaldoMe['PH'];
  CUTI: SaldoMe['CUTI'];
}

export interface MutasiItem {
  id: string;
  tanggal: string;
  jenis: string;
  delta: number;
  sumber: string;
  catatan: string;
  kedaluwarsa: string | null;
}

export interface Pengajuan {
  id: string;
  user_id: string;
  nama: string;
  jenis: JenisPengajuan;
  tgl_mulai: string;
  tgl_selesai: string;
  hari: number;
  alasan: string;
  ada_lampiran: boolean;
  lampiran_nama: string | null;
  lampiran_url: string | null;
  status: StatusPengajuan;
  head_oleh: string;
  head_nota: string;
  hrd_oleh: string;
  hrd_nota: string;
  berubah: number;
}

/** POST /hris/requests body: note the dari/sampai keys. */
export interface PengajuanBody {
  jenis: JenisPengajuan;
  dari: string;
  sampai?: string;
  alasan: string;
  lampiran?: string;
  lampiran_nama?: string;
}

export interface KalenderHari {
  id: string;
  tanggal: string;
  nama: string;
  jenis: 'NASIONAL' | 'PERUSAHAAN';
  sumber: string;
}

// Monthly attendance log (GET /hris/riwayat?bulan=YYYY-MM): one row per
// calendar day, server-assembled so the PWA needs no jadwal module grant.
export type JenisHariLog =
  | 'kerja'
  | 'libur-umum'
  | 'libur-jadwal'
  | 'cuti'
  | 'izin'
  | 'off'
  | 'absen'
  | 'tanpa-jadwal'
  | 'tak-diketahui'
  | 'masa-depan';

export interface RiwayatShift {
  kode: string;
  mulai: string;
  selesai: string;
  lintas_hari: boolean;
  sumber: string;
  libur: number;
}

export interface RiwayatHari {
  tanggal: string;
  jenis: JenisHariLog;
  masuk: PunchItem | null;
  pulang: PunchItem | null;
  tanpaMasuk: boolean;
  kalender: KalenderHari | null;
  shift: RiwayatShift | null;
}

export interface RiwayatRingkasan {
  terlambat: number;
  pulang_awal: number;
  absen: number;
  tidak_clock_in: number;
  hadir: number;
  menunggu: number;
  terjadwal: number;
}

export interface RiwayatResponse {
  bulan: string;
  dari: string;
  sampai: string;
  hari: RiwayatHari[];
  ringkasan: RiwayatRingkasan;
  rosterTakTerbaca: boolean;
  lokasi: LokasiAbsen[];
}

// Payroll / score (B3 surface)
export interface Periode {
  bulan: string;
  status: 'TERBUKA' | 'TERKUNCI';
}

export interface SkorKomponen {
  bobot: number;
  skor: number;
  kelengkapan: number;
}

export interface PeopleScore {
  user_id: string;
  nama: string;
  bulan: string;
  formula_versi: number;
  komponen: Record<string, SkorKomponen>;
  skor: number;
  kelengkapan: number;
  terkunci: boolean;
  diranking: boolean;
}

export interface KpiItem {
  id: string;
  nama: string;
  target: number;
  arah: string;
  bobot: number;
  sumber: string;
  nilai: number | null;
  capaian: number | null;
}

export interface KpiDivisi {
  divisi: string;
  bulan: string;
  skor: number | null;
  item: KpiItem[];
  kelengkapan: number;
}

// Recruitment + tickets + onboarding (B5/B6 surface)
export type TahapPelamar =
  | 'BARU'
  | 'DISARING'
  | 'INTERVIEW'
  | 'DITAWARI'
  | 'DITERIMA'
  | 'DITOLAK';

export interface Lowongan {
  id: string;
  posisi: string;
  divisi: string;
  status: string;
}

export interface Tiket {
  id: string;
  judul: string;
  dariDivisi: string;
  keDivisi: string;
  pemohon: string;
  pelaksana: string;
  pelaksana_nama: string;
  status: string;
  prioritas: string;
  tenggat: string;
  proyek: string;
  detail: string;
  berubah: number | null;
}

export interface LangkahOnboarding {
  kunci: string;
  judul: string;
  tenggat: string | null;
  selesai: boolean;
}

export interface OnboardingSaya {
  id: string;
  user_id: string;
  divisi: string;
  mulai: string;
  status: string;
  langkah: LangkahOnboarding[];
  maju: [number, number];
  program_akademi_id: string | null;
  program_judul: string | null;
}

export interface Pelanggaran {
  id: string;
  user_id: string;
  nama: string;
  tanggal: string;
  jenis: string;
  tingkat: string;
  sp_ke: number;
  keterangan: string;
  status: string;
  dibuat_oleh: string;
  berubah: number;
}

export interface TarifMeal {
  id: string;
  divisi: string;
  grade: string;
  nominal: number;
  berlaku_dari: string;
  berubah: number;
}

export interface BarisMeal {
  user_id: string;
  nama: string;
  divisi: string;
  grade: string;
  hari_hadir: number;
  nominal: number;
  total: number;
  rincian: string[];
}

export interface RekapMeal {
  bulan: string;
  terkunci: boolean;
  dikunci_oleh: string;
  dikunci_at: number;
  baris: BarisMeal[];
  total: number;
}

export interface PermintaanTenaga {
  id: string;
  divisi: string;
  posisi: string;
  jumlah: number;
  jenis: string;
  alasan: string;
  dibutuhkan_tgl: string | null;
  kualifikasi: string;
  status: string;
  pemohon_id: string;
  berubah: number;
}

export interface Lowongan {
  id: string;
  permintaan_id: string;
  posisi: string;
  kriteria: string;
  status: string;
  berubah: number;
  pelamar: number;
}

export interface Pelamar {
  id: string;
  lowongan_id: string;
  nama: string;
  kontak: Record<string, string> | null;
  ada_cv: boolean;
  cv_nama: string | null;
  tahap: TahapPelamar;
  catatan: string;
  draft_user_id: string | null;
  hapus_setelah: string | null;
  skrining: { skor: number | null; ringkasan: string | null; provider: string; model: string; waktu: number } | null;
  berubah: number;
}

export interface SkorFormula {
  versi: number;
  berlaku_dari: string | null;
  komponen: Record<string, number>;
  berubah?: number;
}

// GET /hris/pengguna: roster id + name + division for HR pickers.
export interface PenggunaItem {
  id: string;
  nama: string;
  divisi: string;
}

export interface PenggunaResponse {
  pengguna: PenggunaItem[];
}

// GET /hris/skor answers one object per month, never a bare list.
export interface SkorListResponse {
  bulan: string;
  formula: SkorFormula;
  skor: PeopleScore[];
}

export interface TemplateLangkah {
  kunci: string;
  judul: string;
  tenggat_hari?: number;
}

export interface OnboardingTemplate {
  id: string;
  divisi: string;
  langkah: TemplateLangkah[];
  program_akademi_id: string | null;
}
