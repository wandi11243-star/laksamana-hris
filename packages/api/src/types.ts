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
  // Block shift hours (J4). Absent on old servers and on plain shifts.
  blok?: BlokShift[];
  // The shift's own punch rules; null = general setting / fixed hours. Absent on old servers.
  toleransi?: number | null;
  fleksibel_menit?: number | null;
  // Only on a DW's shift (sumber 'DW'): the assignment it comes from.
  ajuan_id?: string;
  divisi?: string;
  posisi?: string;
  urutan?: number;
  jumlah?: number;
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
  // 1-based block on a SPLIT shift (J4). Absent on old servers.
  blok?: number;
  // Number of configured blocks captured when this punch was recorded.
  jumlah_blok?: number;
  // Work minutes counted from this MASUK (flexible hours).
  fleksibel_menit?: number | null;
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
  /** How many days back crew may file a correction (setting koreksiMaksHari). */
  koreksiMaksHari?: number;
}

export interface TodayResponse {
  siapa: { id: string; nama: string };
  tgl: string;
  waktuServer: number;
  jam: string;
  shift: ShiftHari | null | false;
  masuk: PunchItem | null;
  pulang: PunchItem | null;
  // A block shift's current block and every punch of the day (J4). Absent
  // on old servers, so readers fall back to plain-shift behaviour.
  blokAktif?: number;
  ketukanHariIni?: PunchItem[];
  wajahTerdaftar: boolean;
  // Stored descriptor count for the "Lengkapi wajah" card (W3). Missing on
  // old servers, so readers fall back to hiding the card.
  wajahJumlah?: number;
  lokasi: LokasiAbsen[];
  perhatian: Perhatian[];
  lingkup: string;
  /** True only for module admins and superadmins, the only /kelola entry role. */
  bolehKelola?: boolean;
  /** Kelola Akses grant to change attendance. */
  bolehUbahAbsen?: boolean;
  /** True when the user id sits in the HRIS `finance` settings list. */
  bolehFinance?: boolean;
  /** True for HR, heads, and users with an announcement-only grant. */
  bolehPengumuman?: boolean;
  bolehSetujuRekrutmen?: boolean;
  /** True when the user is allowed to manage salary components. */
  bolehAturKomponen?: boolean;
  /** HRIS pages Kelola Akses closed for this login; absent on old servers. */
  halamanDitutup?: string[];
  // A10-A26 fields: absent on old servers, always read with fallbacks.
  aturan?: AturanAbsen;
  targetMenit?: number | null;
  /** Clock-out target source, derived from the saved MASUK snapshot. */
  targetAsal?: 'ROSTER' | 'PER_ORANG' | 'SHIFT_BAWAAN' | 'FLEKSIBEL' | 'CADANGAN' | null;
  bolehPulang?: string | null;
  // Oldest unclosed MASUK from a past work date (forgot clock-out) within
  // koreksiMaksHari. Clock in is blocked until it is closed. Absent (or null)
  // on old servers and when nothing is open.
  sisaKemarin?: SisaKemarin | null;
  /** F12: Kepala this user stands in for today (empty when nobody's wakil). `lingkup` stays `sendiri`. */
  mewakili?: Mewakili[];
  /** #427: `DW` for a Pekerja Harian login (reduced crew app); absent on old servers, read as KARYAWAN. */
  jenis?: 'KARYAWAN' | 'DW';
  dw_id?: string | null;
  /** #427 phase 2, DW only: whether punching is open for this DW. */
  absen_dw?: DwAbsenStatus;
  /** #427 phase 2, DW only: today's approved assignments with their absen result. */
  ajuan_hari_ini?: DwAjuanHariIni[];
  /** #427 phase 3, DW only: recent dadakan days with HRD's verdict. */
  dadakan?: DwDadakanSaya[];
}

/** One active approval delegation seen from the wakil's side (me/today). */
export interface Mewakili {
  divisi: string;
  divisi_nama: string;
  kepala_nama: string;
  /** Inclusive last day of the delegation, YYYY-MM-DD (WIB). */
  sampai: string;
}

/** Unclosed clock-in from a past work date waiting for its clock-out. */
export interface SisaKemarin {
  tanggal_kerja: string;
  arah: 'PULANG';
  blok: number;
  masuk_jam: string;
  masuk_waktu: number;
  /** false: a normal PULANG now still pairs to this MASUK (shift running). */
  perlu_koreksi: boolean;
}

export interface PengumumanRingkas {
  id: string;
  judul: string;
  cuplikan: string;
  status: 'draft' | 'published' | 'archived';
  semua: boolean;
  divisi_ids: string[];
  divisi_nama: string[];
  author_id: string;
  author_name: string;
  created_at: string | null;
  published_at: string | null;
  updated_at: string | null;
  berubah: number;
}

export interface PengumumanDetail extends PengumumanRingkas {
  isi: string;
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

export type StatusRekapAbsensi =
  | 'HADIR'
  | 'TELAT'
  | 'TIDAK_LENGKAP'
  | 'ALFA'
  | 'CUTI'
  | 'PH'
  | 'IZIN'
  | 'LIBUR'
  | 'BELUM_DIJADWALKAN'
  | 'AKAN_DATANG'
  | 'LUAR_MASA';

export interface HariRekapAbsensi {
  status: StatusRekapAbsensi;
  shift: string | null;
  masuk: string | null;
  pulang: string | null;
  telat_menit: number;
}

export interface TotalRekapAbsensi {
  hadir: number;
  telat: number;
  tidak_lengkap: number;
  alfa: number;
  cuti: number;
  ph: number;
  izin: number;
  izin_dibayar: number;
  izin_tak_dibayar: number;
  luar_masa: number;
  libur: number;
  belum_dijadwalkan: number;
  akan_datang: number;
  telat_menit: number;
}

export interface BarisRekapAbsensi {
  user_id: string;
  nama: string;
  divisi_id: string;
  divisi: string;
  jabatan: string | null;
  hari: Record<string, HariRekapAbsensi>;
  total: TotalRekapAbsensi;
}

export interface RekapAbsensi {
  bulan: string;
  terkunci: boolean;
  dikunci_oleh: string | null;
  dikunci_at: number | null;
  tanggal: string[];
  baris: BarisRekapAbsensi[];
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
  PH: {
    saldo: number;
    hangus_dekat: Array<{
      id: string;
      sisa: number;
      kedaluwarsa: string | null;
      tanggal: string;
    }>;
  };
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
  izin_jenis_id?: string | null;
  izin_jenis_nama?: string;
  izin_dibayar?: boolean | null;
  /** Frozen monthly paid-day cap at final approval; null means unlimited. */
  izin_batas_dibayar_hari?: number | null;
  tgl_mulai: string;
  tgl_selesai: string;
  hari: number;
  // Days that actually charge the balance (days off excluded); older rows omit
  // it and fall back to `hari`.
  hari_saldo?: number;
  alasan: string;
  ada_lampiran: boolean;
  lampiran_nama: string | null;
  lampiran_url: string | null;
  status: StatusPengajuan;
  // Filing time (created_at), ms since epoch; nullable per contract.
  diajukan_at: number | null;
  head_oleh: string;
  /** Head decision time, ms since epoch; 0 while undecided. */
  head_at?: number;
  head_nota: string;
  hrd_oleh: string;
  /** HRD decision time, ms since epoch; 0 while undecided. */
  hrd_at?: number;
  hrd_nota: string;
  berubah: number;
  /** Frozen approval chain; absent on legacy two-step rows. */
  tahapan?: TahapPengajuan[];
}

/** One step of a request's approval chain (the F12 `mewakili` pair is set when a wakil decided). */
export interface TahapPengajuan {
  id: string;
  urutan: number;
  peran: string;
  status: string;
  oleh_id?: string | null;
  nota?: string | null;
  diputus_at?: number;
  mewakili_id?: string | null;
  /** Name of the Kepala the wakil represented. */
  mewakili?: string | null;
}

/** Per-kind izin configuration returned by GET /hris/izin-jenis. */
export interface JenisIzin {
  id: string;
  nama: string;
  dibayar: boolean;
  /** Null means unlimited paid days while dibayar is true. */
  batas_dibayar_hari: number | null;
  tanpa_kepala: boolean;
  bukti_rahasia: boolean;
  bukti_galeri: boolean;
  mundur_koreksi: boolean;
  wajib_bukti: boolean;
  aktif: boolean;
  urutan: number;
  berubah: number;
}

export interface PengajuanBody {
  jenis: JenisPengajuan;
  // Required for IZIN: an active kind from GET /hris/izin-jenis.
  izin_jenis_id?: string;
  dari: string;
  sampai?: string;
  alasan: string;
  lampiran?: string;
  lampiran_nama?: string;
  // Optional idempotency key (max 64 chars); same key + payload replays.
  idempotency_key?: string;
}

/** GET /hris/requests with page/per_page answers {data, meta} (bare list otherwise). */
export interface PengajuanPage {
  data: Pengajuan[];
  meta: MetaHalaman;
}

/** POST /hris/balances/koreksi-kedaluwarsa body: PH earn rows only. */
export interface KoreksiKedaluwarsaBody {
  mutasi_id: string;
  kedaluwarsa?: string | null;
  catatan: string;
}

/** One opening-balance row for POST /hris/balances/import. */
export interface ImporMutasiItem {
  user: string;
  jenis: 'CUTI' | 'PH';
  jumlah: number;
  tanggal: string;
  kedaluwarsa?: string | null;
  catatan?: string;
  kunci?: string;
}

/** POST /hris/balances/import JSON body (multipart file + coba also accepted). */
export interface ImporMutasiBody {
  mutasi: ImporMutasiItem[];
  coba?: boolean;
}

/** POST /hris/balances/import answer: per-row errors never abort the run. */
export interface ImporMutasiHasil {
  dibuat: number;
  dilewati: number;
  galat: Array<{ baris?: number; pesan: string }>;
  coba: boolean;
}

/** GET /hris/requests/preview: what the server would charge for a filing. */
export interface PratinjauHariPengajuan {
  /** Calendar days in the chosen range. */
  hari: number;
  /** Days actually charged to the balance. */
  hari_saldo: number;
  /** Dates in the range that are not charged (roster OFF, calendar holiday). */
  tanggal_libur: string[];
  /** Current balance for the kind; null when the kind has no balance (IZIN). */
  saldo: number | null;
  /** False when the balance cannot cover hari_saldo. */
  cukup: boolean;
}

/** CUTI_BERSAMA: office staff off without a saldo cut; shift crew work a normal day. */
export type JenisKalender = 'NASIONAL' | 'PERUSAHAAN' | 'CUTI_BERSAMA';

export interface KalenderHari {
  id: string;
  tanggal: string;
  nama: string;
  jenis: JenisKalender;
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
  blok?: BlokShift[];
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
export type TahapPipeline =
  | 'BARU'
  | 'DISARING'
  | 'INTERVIEW'
  | 'DITAWARI'
  | 'DITERIMA'
  | 'DITOLAK'
  | 'MUNDUR';

export type TahapLamaran = TahapPipeline | 'PRASELEKSI' | 'ARSIP';

export type SumberLamaran =
  | 'WA'
  | 'DATANG'
  | 'RUJUKAN'
  | 'MEDSOS'
  | 'ARSIP'
  | 'LAINNYA'
  | 'WEBSITE';

// Days in the current stage against the allowed days; null for final stages.
export type StatusSla = 'ok' | 'batas' | 'lewat';

export interface LamaranBaris {
  id: string;
  kandidat_id: string;
  nama: string;
  lowongan_id: string;
  posisi: string;
  divisi: string;
  divisi_nama: string | null;
  jenis_kerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  tahap: TahapLamaran;
  sumber: SumberLamaran;
  ada_cv: boolean;
  /** Share of the vacancy criteria found in the CV text; null when there is nothing to compare. */
  cocok?: number | null;
  /** AI reading for this vacancy; null when never compared with it. */
  analisa?: { kelompok: KelompokCv; skor: number } | null;
  dibuat: number;
  berubah: number;
  asal?: string | null;
  nomor_sama?: boolean;
  aksi?: AksiLamaran;
  jadwal_berikut?: Pick<Wawancara, 'id' | 'mulai_at' | 'jenis' | 'status'> | null;
  konversi?: string;
  hari_di_tahap?: number | null;
  batas_hari?: number | null;
  status_sla?: StatusSla | null;
}

export type AksiLamaran =
  | 'SARING'
  | 'PANGGIL'
  | 'LIHAT_JADWAL'
  | 'CATAT_HASIL'
  | 'TAWARKAN'
  | 'CATAT_JAWABAN'
  | 'LANJUTKAN_KONVERSI'
  | 'JADIKAN_KARYAWAN'
  | 'MASUKKAN_POOL'
  | null;

export interface LangkahKonversi {
  status: 'ok' | 'gagal' | string;
  pesan: string;
  waktu?: string;
}

export interface KonversiPratinjau {
  jenis_kerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  /** Lamaran version; send back as `berubah` on POST. */
  berubah: number;
  nama: string;
  hp: string;
  email: string | null;
  domisili: string | null;
  divisi: string;
  divisi_id: string | null;
  divisi_nama: string | null;
  posisi: string;
  tanggal_mulai: string | null;
  nominal: number | null;
  satuan: 'BULAN' | 'HARI' | 'SHIFT' | null;
  konversi: string;
  langkah: Record<string, LangkahKonversi>;
  akun_mirip: Array<{ id: string; name: string; sudah_karyawan: boolean }>;
  jabatan: Array<{ id: string; nama: string }>;
  status_kerja: string[];
  dw_mirip: { id: string; nama: string; status: string } | null;
}

export interface KonversiHasil {
  konversi: 'SELESAI' | 'PERLU_DILANJUTKAN' | string;
  langkah: Record<string, LangkahKonversi>;
  user_id: string | null;
  onboarding_id: string | null;
  dw_pekerja_id: string | null;
  /** #427: the DW's new HRIS login, only in the call that creates it (PIN shown once); else null. */
  akun?: DwAkunSiapBaru | null;
  akun_galat?: string;
}

export interface Wawancara {
  id: string;
  lamaran_id: string;
  jenis: 'WAWANCARA' | 'COBA_KERJA';
  mulai_at: number;
  lokasi: string;
  yang_dibawa: string | null;
  status: 'TERJADWAL' | 'HADIR' | 'TIDAK_DATANG' | 'DIBATALKAN';
  wa_dibuka_at: number | null;
  kriteria: Array<{ label: string; skor: number | null }> | null;
  catatan: string | null;
  kesimpulan: 'LANJUT' | 'PERTIMBANGKAN' | 'TIDAK' | null;
  dinilai_oleh: string | null;
  dinilai_at: number | null;
  batal_catatan: string | null;
  berubah: number;
}

export interface JadwalBaris {
  id: string;
  lamaran_id: string;
  jenis: 'WAWANCARA' | 'COBA_KERJA';
  mulai_at: number;
  lokasi: string;
  status: 'TERJADWAL' | 'HADIR' | 'TIDAK_DATANG' | 'DIBATALKAN';
  nama: string;
  posisi: string;
  lewat: boolean;
}

export interface KandidatDetail {
  id: string;
  nama: string;
  hp_samar: string;
  domisili: string | null;
  catatan: string | null;
  tag: string[];
  sumber_awal: string;
  terakhir_aktif_at: number | null;
  hapus_setelah: number | null;
  berubah: number;
  hp: string;
  email: string | null;
}

export interface RiwayatLamaran {
  dari: string;
  ke: TahapLamaran;
  alasan: string | null;
  catatan: string | null;
  oleh: string;
  waktu: number;
}

export interface LamaranDetail {
  id: string;
  divisi_nama?: string | null;
  /** Vacancy criteria found in the CV text; null when there is nothing to compare. */
  cocok?: {
    persen: number;
    ditemukan: string[];
    belum: string[];
    /** Match per part; a part the vacancy says nothing about is missing. */
    rincian?: Array<{ bagian: 'POSISI' | 'KEAHLIAN' | 'PENGALAMAN'; persen: number }>;
  } | null;
  /** AI reading of this CV; null when it was never analysed. */
  analisa?: AnalisaCv | null;
  saring?: SaringCepat | null;
  tanda?: TandaPelamar[];
  /** What the CV text mentions; null without readable CV text. */
  profil_cv?: { pendidikan: string | null; pengalaman_tahun: number | null } | null;
  /** The manpower request behind the vacancy. */
  permintaan_id?: string | null;
  kandidat_id: string;
  /** Null, like the vacancy fields below, while the CV is kept for a later vacancy. */
  lowongan_id: string | null;
  posisi: string | null;
  divisi: string | null;
  jenis_kerja: 'KARYAWAN' | 'PEKERJA_HARIAN' | null;
  kumpulan?: boolean;
  lowongan_status: string | null;
  tahap: TahapLamaran;
  sumber: SumberLamaran;
  catatan: string | null;
  alasan_tolak: string | null;
  alasan_catatan: string | null;
  ada_cv: boolean;
  cv_nama: string | null;
  cv_jenis?: 'PDF' | 'GAMBAR' | null;
  dibuat: number;
  diputus_at: number | null;
  berubah: number;
  asal?: string | null;
  undangan_id?: string | null;
  formulir?: FormulirKarir | null;
  nomor_sama?: boolean;
  nomor_bukti?: string | null;
  hari_di_tahap?: number | null;
  batas_hari?: number | null;
  status_sla?: StatusSla | null;
  persetujuan?: PersetujuanKarirLamaran[];
  aksi?: AksiLamaran;
  wawancara?: Wawancara[];
  penawaran: Penawaran[];
  konversi?: {
    status: string;
    user_id: string | null;
    onboarding_id: string | null;
    dw_pekerja_id: string | null;
    langkah?: Record<string, LangkahKonversi>;
  };
  kandidat: KandidatDetail;
  lamaran_lain: Array<{
    id: string;
    lowongan_id: string | null;
    posisi: string | null;
    tahap: TahapLamaran;
  }>;
  riwayat: RiwayatLamaran[];
}

export interface Penawaran {
  id: string;
  lamaran_id: string;
  versi: number;
  posisi: string;
  nominal: number;
  satuan: 'BULAN' | 'HARI' | 'SHIFT';
  tanggal_mulai: string | null;
  catatan: string | null;
  jawaban: 'MENUNGGU' | 'DITERIMA' | 'DITOLAK' | 'DIUBAH';
  jawaban_catatan: string | null;
  jawaban_at: number | null;
  berubah: number;
  nomor_surat: string | null;
  rincian: RincianPenawaran | null;
}

export interface RincianPenawaran {
  status_pegawai: string;
  training_bulan: number;
  waktu_kerja: string;
  waktu_libur: string;
  komponen_training: Array<{ nama: string; nominal: number }>;
  kontrak_bulan: number;
  waktu_libur_kontrak: string;
  komponen_kontrak: Array<{
    nama: string;
    nominal: number | null;
    teks: string | null;
  }>;
}

export interface RingkasanLamaran {
  per_tahap: Record<TahapPipeline, number>;
  aktif: number;
  selesai: number;
  diterima?: number;
  jumlah?: number;
}

export interface Pemenuhan {
  label: 'SEDANG_DICARI' | 'TERISI' | 'TERPENUHI' | 'DITUTUP';
  terisi: number;
  jumlah: number;
  mulai_kerja: string | null;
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

// Elapsed days of a manpower request, WIB calendar days.
export interface LamaProsesPermintaan {
  menunggu_persetujuan: number;
  proses_hr: number;
  menunggu_mulai: number;
  total: number;
  target: number;
  lewat: boolean;
  sisa: number;
  selesai: boolean;
}

export type LevelPermintaan = 'CREW' | 'STAFF' | 'LEAD' | 'MANAGER';

export interface PermintaanTenaga {
  id: string;
  divisi: string;
  divisi_nama: string | null;
  lowongan_status: 'DRAF' | 'BUKA' | 'TUTUP' | null;
  posisi: string;
  jumlah: number;
  jenis: string;
  jenis_kerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
  alasan: string;
  dibutuhkan_tgl: string | null;
  kualifikasi: string;
  status: string;
  pemohon_id: string;
  pemohon_nama?: string | null;
  dibuat?: number | null;
  jumlah_final: number | null;
  alasan_ubah: string;
  level?: LevelPermintaan | null;
  mendesak?: boolean;
  biaya_per_orang?: number | null;
  hr_oleh?: string;
  hr_nota?: string;
  penyetuju_oleh?: string;
  penyetuju_nota?: string;
  hr_at?: number;
  penyetuju_at?: number;
  berubah: number;
  pemenuhan?: Pemenuhan;
  ditunda?: boolean;
  ditunda_sejak?: number | null;
  ditunda_alasan?: string;
  jeda_hari?: number;
  lama?: LamaProsesPermintaan | null;
}

export type JenisTindakRekrutmen =
  | 'PERMINTAAN_BARU'
  | 'PROSES_LEWAT_TARGET'
  | 'DRAF_BELUM_TERBIT'
  | 'LAMARAN_LEWAT_BATAS';

/** GET /hris/rekrutmen/dasbor. Hand-written: the OpenAPI response is the generic envelope. */
export interface DasborRekrutmen {
  kartu: {
    orang_dibutuhkan: number;
    kandidat_proses: number;
    buffer_siap: number;
    rata_proses_hr: number | null;
    rata_contoh: number;
    rata_bulan: number;
    perlu_ditindak: number;
  };
  berjalan: Array<{
    id: string;
    posisi: string;
    divisi_nama: string | null;
    level: LevelPermintaan | null;
    mendesak: boolean;
    ditunda: boolean;
    jumlah: number;
    terisi: number;
    lowongan_status: string;
    tahap: Record<'BARU' | 'DISARING' | 'INTERVIEW' | 'DITAWARI' | 'DITERIMA', number>;
    proses_hr: number;
    target: number | null;
    lewat: boolean;
  }>;
  perlu_ditindak: Array<{ jenis: JenisTindakRekrutmen; ref: string; teks: string }>;
}

/** GET /hris/rekrutmen/buffer. Hand-written: the OpenAPI response is the generic envelope. */
export interface BufferRekrutmen {
  kelompok: Array<{
    posisi: string;
    jenis_kerja: 'KARYAWAN' | 'PEKERJA_HARIAN';
    jumlah: number;
    kandidat: Array<{
      id: string;
      nama: string;
      hp_samar: string;
      domisili: string | null;
      tag: string[];
      alasan: 'KUOTA' | 'MUNDUR' | 'DISIMPAN';
      kesimpulan: 'LANJUT' | 'PERTIMBANGKAN' | null;
      lamaran_id: string;
      terakhir_aktif_at: number;
      hapus_setelah: string | null;
    }>;
  }>;
  /** Ready stock against the target per position, lowest fill first. */
  stok?: Array<{ posisi: string; siap: number; target: number; dibutuhkan: boolean }>;
  di_bawah_target?: number;
  total: number;
  retensi_bulan: number;
}

export interface Lowongan {
  id: string;
  permintaan_id: string;
  posisi: string;
  /** A folder for CVs without a position, not a real vacancy. */
  kumpulan?: boolean;
  divisi?: string;
  divisi_nama?: string | null;
  jenis_kerja?: 'KARYAWAN' | 'PEKERJA_HARIAN';
  jumlah?: number;
  biaya_per_orang?: number | null;
  deskripsi?: string | null;
  tutup_tgl?: string | null;
  terbit_at?: string | null;
  terbit_oleh?: string;
  kriteria: string;
  status: string;
  berubah: number;
  hitung?: Record<TahapPipeline, number>;
  diterima?: number;
  /** Applicants still on Daftar Calon, not in the Pipeline yet. */
  menunggu?: number;
  asal_hitung?: Record<string, number>;
  // Rekrutmen Fase 4 (website karir). Hand-written until `pnpm gen:api` covers it.
  slug?: string | null;
  kode_link?: string | null;
  tampil?: TampilLowongan;
  tentang_peran?: string | null;
  tanggung_jawab?: string | null;
  kualifikasi_publik?: string | null;
  /** Must-haves for Analisa CV, one per line; HR only, never on the website. */
  syarat_wajib?: string | null;
  saring?: PengaturanSaring;
  /** Criteria left out of every score because they name a personal trait. */
  kriteria_dilewati?: Array<{ teks: string; jenis: string }>;
  waktu_kerja?: WaktuKerjaKarir[] | null;
  usia_min?: number | null;
  url_publik?: string | null;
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

// ADR-0012 (E + J): karyawan, org chart, divisi, jabatan, shift, roster.
// Field names mirror the backend shapes exactly:
// HrisKaryawanService::shape/detail, HrisDivisiService::shape,
// HrisJabatanService::shape/shapeLevel, HrisShiftService::shape,
// HrisRosterService::bulan/rekap/aturan/jadwalSaya.

export type StatusKerja = 'PROBATION' | 'KONTRAK' | 'TETAP' | 'MAGANG';
export type AlasanKeluar = 'RESIGN' | 'KONTRAK_HABIS' | 'PHK' | 'LAINNYA';

export interface KaryawanDivisiRingkas {
  id: number;
  kode: string;
  nama: string;
  jenis: string;
}

export interface KaryawanJabatanRingkas {
  id: number;
  nama: string;
  level: string | null;
  level_urutan: number;
}

export interface KaryawanAtasanRingkas {
  user_id: string;
  nama: string;
  otomatis: boolean;
}

export interface Karyawan {
  user_id: string;
  nama: string;
  aktif: boolean;
  tim: string;
  divisi: KaryawanDivisiRingkas | null;
  divisi_impor: string | null;
  jabatan: KaryawanJabatanRingkas | null;
  jabatan_impor: string | null;
  atasan_user_id: string | null;
  shift_bawaan: string | null;
  atasan: KaryawanAtasanRingkas | null;
  status_kerja: StatusKerja | string;
  tanggal_gabung: string | null;
  akhir_percobaan: string | null;
  akhir_kontrak: string | null;
  tanggal_keluar: string | null;
  alasan_keluar: AlasanKeluar | string | null;
  catatan_keluar: string | null;
  berubah: number;
  /** Days to the current contract end (list rows only), null when none. */
  kontrak_sisa_hari?: number | null;
  // Personal data: Pengelola only, absent for Kepala Divisi reads.
  nik?: string | null;
  jenis_kelamin?: string | null;
  tanggal_lahir?: string | null;
  alamat?: string | null;
  kontak_darurat_nama?: string | null;
  kontak_darurat_hp?: string | null;
  no_hp?: string;
  email?: string;
  // Extra personal fields. The keys exist (null when empty) only once the
  // server has the columns; absent means "not supported yet", not "empty".
  tempat_lahir?: string | null;
  agama?: string | null;
  status_nikah?: string | null;
  golongan_darah?: string | null;
  alamat_ktp?: string | null;
  bpjs_tk?: string | null;
  bpjs_kes?: string | null;
}

export interface RiwayatKaryawan {
  kolom: string;
  dari: string | null;
  ke: string | null;
  berlaku_dari: string;
  catatan: string | null;
  oleh: string;
}

/** Contract kinds as the API sends them (F13). */
export type JenisKontrak = 'PROBATION' | 'PKWT' | 'PKWTT' | 'MAGANG';
export type StatusKontrak = 'AKTIF' | 'AKAN_DATANG' | 'SELESAI' | 'DIBATALKAN';
export type KeputusanKontrak = 'DIPERPANJANG' | 'DIANGKAT' | 'DIAKHIRI';
export type KategoriDokumen = 'KTP' | 'KK' | 'NPWP' | 'BPJS' | 'IJAZAH' | 'SERTIFIKAT' | 'LAINNYA';

/** File metadata; `url` is a protected path, fetch it with the Bearer token. */
export interface BerkasMeta {
  nama: string;
  mime: 'application/pdf' | 'image/jpeg' | 'image/png';
  ukuran: number;
  url: string;
}

export interface Kontrak {
  /** null for the synthesized read-only `profil` entry. */
  id: string | null;
  sumber: 'kontrak' | 'profil';
  jenis: JenisKontrak;
  mulai: string | null;
  akhir: string | null;
  sisa_hari: number | null;
  status: StatusKontrak;
  keputusan: KeputusanKontrak | null;
  diputus_at: string | null;
  berkas: BerkasMeta | null;
  dibatalkan_at: string | null;
  // HR view only; the crew endpoint omits these.
  catatan?: string | null;
  diputus_oleh?: string | null;
  dibuat_oleh?: string;
  dibatalkan_oleh?: string | null;
  alasan_batal?: string | null;
  berubah?: number;
  /** Write responses only. */
  peringatan?: string[];
  /** POST (create) response only, #416: the salary change scheduled with the contract; null when none. Not yet in the OpenAPI schema. */
  gaji_baru?: { pokok: number; berlaku_tanggal: string | null } | null;
}

/** POST /hris/kelola/karyawan/{userId}/kontrak body. `gaji_baru` (#416) only for PROBATION -> PKWT/PKWTT. */
export interface KontrakBaruBody {
  jenis: JenisKontrak;
  mulai: string;
  akhir?: string;
  catatan?: string;
  gaji_baru?: number;
}

export interface KontrakMeta {
  aktif_id: string | null;
  pkwt_total_hari: number;
  pkwt_mendekati_batas: boolean;
  pkwt_lewat_batas: boolean;
}

export interface DokumenKaryawan {
  id: string;
  user_id: string;
  kategori: KategoriDokumen;
  judul: string;
  berlaku_sampai: string | null;
  sisa_hari: number | null;
  catatan: string | null;
  berkas: BerkasMeta;
  diunggah_oleh: string;
  created_at: string;
}

export interface KaryawanDetail extends Karyawan {
  bawahan: Array<{ user_id: string; nama: string }>;
  riwayat: RiwayatKaryawan[];
  // Legacy shiftKru fallback (P1-2 transition hint, null when none).
  shift_lama?: string | null;
}

export interface CalonKaryawan {
  user_id: string;
  nama: string;
  tim: string;
}

export interface NodeStruktur {
  user_id: string;
  nama: string;
  jabatan: string | null;
  level_urutan: number;
  divisi_id: number | null;
  divisi: string | null;
  atasan_user_id: string | null;
  atasan_otomatis: boolean;
  /** Heads their own Divisi; missing on older servers. */
  kepala?: boolean;
}

export interface KepalaDivisi {
  user_id: string;
  nama: string;
}

export interface Divisi {
  id: number;
  kode: string;
  nama: string;
  jenis: string;
  urutan: number;
  aktif: boolean;
  anggota: number;
  kepala: KepalaDivisi[];
  berubah: number;
  // Rekrutmen Fase 4: public career-site copy for this division.
  karir_ringkas?: string | null;
  karir_deskripsi?: string | null;
}

export type JenisDasborTim = 'SEMUA' | 'KARYAWAN' | 'PEKERJA_HARIAN';

export interface KelompokDasborTim {
  kunci: string;
  label: string;
  jumlah: number;
}

export interface DasborTim {
  per_tanggal: string;
  divisi: string | null;
  jenis: JenisDasborTim;
  pilihan_divisi: Array<{ kode: string; nama: string }>;
  aktif: { total: number; karyawan: number; pekerja_harian: number };
  gender: KelompokDasborTim[];
  lama_kerja: { kelompok: KelompokDasborTim[]; rata_rata_bulan: number | null };
  job_level: KelompokDasborTim[];
  status_kerja: KelompokDasborTim[];
  peringatan: string[];
}

export interface LevelJabatan {
  id: number;
  nama: string;
  urutan: number;
  aktif: boolean;
  berubah: number;
}

export interface Jabatan {
  id: number;
  nama: string;
  level_id: number | null;
  level: string | null;
  level_urutan: number;
  divisi_id: number | null;
  urutan: number;
  aktif: boolean;
  dipakai: number;
  berubah: number;
}

export interface JabatanResponse {
  level: LevelJabatan[];
  jabatan: Jabatan[];
}

/** What a Tim change does to access (GET /hris/kelola/tim-otomatis). */
export interface DampakTim {
  akses_hilang: string[];
  akses_baru: string[];
  tim_hilang: string[];
  tim_baru: string[];
  stock_hilang: string[];
  stock_baru: string[];
  jadwal: { dari: string; ke: string } | null;
  ada_yang_hilang: boolean;
}

export interface BarisTimOtomatis {
  user_id: string;
  nama: string;
  divisi: string | null;
  jabatan_id: string | number | null;
  jabatan: string | null;
  tim_sekarang: string;
  /** null when the Karyawan has no Divisi: nothing is proposed. */
  tim_usulan: string | null;
  sama: boolean;
  dampak: DampakTim | null;
}

export interface TimOtomatisResponse {
  /** jabatan id => comma-separated labels */
  label: Record<string, string>;
  baris: BarisTimOtomatis[];
}

export interface HasilTerapkanTim {
  user_id: string;
  nama: string;
  status: 'diterapkan' | 'sama' | 'dilewati';
  pesan: string;
}

export interface BlokShift {
  mulai: string;
  selesai: string;
}

export interface Shift {
  kode: string;
  nama: string;
  warna: string;
  mulai: string;
  selesai: string;
  blok: BlokShift[];
  libur: boolean;
  divisi: string[];
  aktif: boolean;
  urutan: number;
  terkunci: boolean;
  /** Late tolerance in minutes; null = the general setting. Absent on old servers. */
  toleransi?: number | null;
  /** Work minutes counted from a clock-in outside the hours; null = fixed hours. */
  fleksibel_menit?: number | null;
}

export interface RosterKru {
  user_id: string;
  nama: string;
  jabatan: string | null;
  allowed_dates?: string[];
}

export interface RosterSel {
  u: string;
  d: string;
  t: string;
  m: string;
  s: string;
  n: string;
}

export interface RosterAturan {
  maksBeruntun: number;
  jedaMin: number;
}

export interface RosterBulan {
  bulan: string;
  divisi: string;
  hari: string[];
  kru: RosterKru[];
  sel: RosterSel[];
  shift: Shift[];
  aturan: RosterAturan;
  bolehDivisi: string[] | null;
  berubah?: number;
}

export interface RekapRosterKru extends RosterKru {
  per_shift: Record<string, number>;
  hari_kerja: number;
  hari_libur: number;
  kosong: number;
}

export interface RekapRoster {
  bulan: string;
  divisi: string;
  shift: Shift[];
  kru: RekapRosterKru[];
}

export interface RosterRingkasanDivisi {
  divisi_id: string;
  divisi: string;
  kode: string;
  kepala: { user_id: string; nama: string }[];
  kru: number;
  sel_wajib: number;
  sel_terisi: number;
  persen: number;
  sel_kosong: number;
  simpan_terakhir: { at: number; oleh: string } | null;
  selesai: { at: number; oleh_id: string; oleh: string } | null;
  peringatan: number;
}

export interface RosterRingkasan {
  bulan: string;
  mulai: string;
  tenggat: string;
  terkunci: boolean;
  divisi: RosterRingkasanDivisi[];
}

export interface RosterSelesaiResponse {
  bulan: string;
  divisi_id: string;
  selesai: RosterRingkasanDivisi['selesai'];
  sel_kosong: number;
  berubah: number;
}

export interface JadwalSayaItem {
  tanggal: string;
  kode: string;
  nama: string;
  warna: string;
  mulai: string;
  selesai: string;
  blok: BlokShift[];
  libur: boolean;
}

// Profile change requests with HR approval (issue #344). Five requestable
// contact fields; email/no_hp live on the Office User, the rest on the
// Karyawan row. The official contact never changes at submit.
export type StatusPerubahanProfil =
  | 'MENUNGGU'
  | 'DIPROSES'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN';

export type FieldProfil =
  | 'email'
  | 'no_hp'
  | 'alamat'
  | 'kontak_darurat_nama'
  | 'kontak_darurat_hp';

export interface KontakProfil {
  email: string;
  no_hp: string;
  alamat: string | null;
  kontak_darurat_nama: string | null;
  kontak_darurat_hp: string | null;
}

export interface BedaanProfil {
  field: string;
  lama: string | null;
  baru: string | null;
  terkini: string | null;
  konflik: boolean;
}

export interface PengajuanProfilAktif {
  id: string;
  user_id: string;
  nama: string;
  divisi: string | null;
  status: StatusPerubahanProfil;
  field: string[];
  diajukan_oleh: string;
  diajukan_at: number;
  diputus_oleh: string | null;
  diputus_at: number | null;
  berubah: number;
}

export interface ProfilResponse {
  user_id: string;
  nama: string;
  aktif: boolean;
  tim: string;
  divisi: { id: string; kode: string; nama: string } | null;
  jabatan: { id: string; nama: string } | null;
  status_kerja: string | null;
  kontak: KontakProfil;
  editable_fields: string[];
  revisi_profil: string;
  pengajuan_aktif: PengajuanProfilAktif | null;
  pemutus?: {
    divisi: { id: string; nama: string } | null;
    kepala: { user_id: string; nama: string }[];
    hr_pengganti: boolean;
  };
}

export interface PengajuanProfil {
  id: string;
  user_id: string;
  nama: string;
  status: StatusPerubahanProfil;
  beda: BedaanProfil[];
  field: string[];
  diajukan_oleh: string;
  diajukan_at: number;
  diputus_oleh: string | null;
  diputus_at: number | null;
  catatan: string | null;
  berubah: number;
  apply_account_ok?: boolean;
  apply_core_ok?: boolean;
  apply_galat?: string | null;
  apply_percobaan?: number;
}

/** POST /hris/me/profile-change-requests body. */
export interface PengajuanProfilBody {
  perubahan: Partial<Record<FieldProfil, string | null>>;
  revisi_profil: string;
  idempotency_key: string;
}

/** POST /hris/kelola/perubahan-profil/{id}/decision body. */
export interface PutusanProfilBody {
  status: 'DISETUJUI' | 'DITOLAK';
  catatan?: string;
  berubah: number;
  idempotency_key?: string;
}

export interface MetaHalaman {
  total: number;
  page: number;
  per_page: number;
}

export interface DaftarPerubahanProfil {
  data: PengajuanProfil[];
  meta: MetaHalaman;
}

export interface AntreanPerubahanProfil {
  data: PengajuanProfilAktif[];
  meta: MetaHalaman;
}

// Team roster and shift changes (issue #346). Roster shows schedules,
// never attendance; peer DTOs carry display minimum only.
export interface ShiftTim {
  kode: string;
  nama: string;
  warna: string;
  mulai: string;
  selesai: string;
  lintas_hari: boolean;
  blok: { mulai: string; selesai: string }[];
  libur: boolean;
}

export interface KruTim {
  user_id: string;
  nama: string;
  jabatan: string | null;
  divisi: { kode: string; nama: string } | null;
  milik_sendiri: boolean;
  status: string;
  shift: ShiftTim | null;
}

export interface HariTim {
  tanggal: string;
  kru: KruTim[];
  jumlah: { dijadwalkan: number; tidak_masuk: number; belum_diatur: number };
}

export interface MasalahSel {
  user_id: string;
  nama: string;
  tanggal: string;
  kode: string;
}

export interface RosterTimResponse {
  dari: string;
  sampai: string;
  divisi: string;
  hari: HariTim[];
  masalah: MasalahSel[];
}

export interface DivisiTim {
  id: string;
  kode: string;
  nama: string;
  jenis: string;
}

export type StatusUbahShift =
  | 'MENUNGGU'
  | 'APPLYING'
  | 'DISETUJUI'
  | 'DITOLAK'
  | 'DIBATALKAN';

export interface SelPotret {
  kode: string;
  nama: string;
  mulai: string;
  selesai: string;
  blok: { mulai: string; selesai: string }[];
  libur: boolean;
  m: string;
  s: string;
  n: string;
}

export interface UbahShiftRingkas {
  id: string;
  user_id: string;
  nama: string;
  divisi: { kode: string; nama: string } | null;
  tanggal_kerja: string;
  shift_lama_kode: string;
  shift_baru_kode: string;
  status: StatusUbahShift;
  diajukan_oleh: string;
  diajukan_at: number;
  diputus_oleh: string | null;
  diputus_at: number | null;
  berubah: number;
}

export interface UbahShiftDetail
  extends Omit<
    UbahShiftRingkas,
    'divisi' | 'shift_lama_kode' | 'shift_baru_kode'
  > {
  shift_lama: SelPotret | null;
  shift_baru: SelPotret | null;
  terkini: SelPotret | null;
  konflik: boolean;
  alasan: string;
  catatan: string | null;
}

/** POST /hris/tim/ubah-shift body. */
export interface UbahShiftBody {
  tanggal_kerja: string;
  shift_baru: string;
  alasan: string;
  idempotency_key: string;
}

/** GET /hris/tim/persetujuan: what the caller may decide (heads only). */
export interface PersetujuanResponse {
  ubah_shift: UbahShiftRingkas[];
  koreksi: KoreksiAbsenRingkas[];
  pengajuan: Pengajuan[];
}

export type SumberRoster =
  | 'UBAH_SHIFT'
  | 'PENGAJUAN'
  | 'EDIT_MANUAL'
  | 'SISTEM';

export interface RosterEventItem {
  id: string;
  waktu: number;
  aktor: string;
  sumber: SumberRoster;
  user_id: string;
  nama: string;
  divisi_kode: string | null;
  divisi_nama: string | null;
  tanggal_kerja: string;
  sel_lama: SelPotret | null;
  sel_baru: SelPotret | null;
  ref_pengajuan_id: string | null;
  /** The roster save (hris_roster_simpan) this cell change belongs to. */
  simpan_id?: string | null;
  diajukan_oleh: string | null;
  diajukan_at: number | null;
  diputus_oleh: string | null;
  diputus_at: number | null;
  catatan: string | null;
  berubah: number;
}

/** One roster save by HR or a Kepala Divisi (published directly, logged for HR). */
export interface RosterSimpanItem {
  id: string;
  waktu: number;
  aktor: string;
  aktor_user_id: string;
  peran: 'HR' | 'KEPALA';
  divisi: string[];
  tanggal_dari: string;
  tanggal_sampai: string;
  jumlah_isi: number;
  jumlah_hapus: number;
  jumlah_berubah: number;
  catatan: string | null;
}

export interface AktivitasRosterResponse {
  data: { simpan: RosterSimpanItem[] };
  meta: MetaHalaman;
}

export interface RiwayatRosterResponse {
  data: { event: RosterEventItem[]; menunggu_hr: UbahShiftRingkas[] };
  meta: MetaHalaman;
}

export type StatusKoreksi = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'DIBATALKAN';

export type ArahKoreksi = 'MASUK' | 'PULANG';

// Attendance correction for a past work date: a missing clock-in/out with
// the requested time and reason. The punch row is written only on approval.
export interface KoreksiAbsenRingkas {
  id: string;
  user_id: string;
  nama: string;
  divisi: { kode: string; nama: string } | null;
  tanggal_kerja: string;
  arah: ArahKoreksi;
  jam: string;
  status: StatusKoreksi;
  diajukan_oleh: string;
  diajukan_at: number;
  diputus_oleh: string | null;
  diputus_at: number | null;
  berubah: number;
}

export interface KoreksiAbsenDetail extends KoreksiAbsenRingkas {
  alasan: string;
  catatan: string | null;
  blok?: number;
  ada_foto?: boolean;
}

/** POST /hris/tim/koreksi-absen body. */
export interface KoreksiAbsenBody {
  tanggal_kerja: string;
  arah: ArahKoreksi;
  jam: string;
  alasan: string;
  idempotency_key: string;
  blok?: number;
  /** Evidence photo, JPEG base64. */
  foto?: string;
}

/** GET /hris/kelola/koreksi-absen: every correction plus the HR fallback queue. */
export interface RiwayatKoreksiResponse {
  data: KoreksiAbsenRingkas[];
  meta: MetaHalaman & { menunggu_hr: KoreksiAbsenRingkas[] };
}

/** GET /hris/kelola/keputusan/jumlah: waiting count per decision kind; null = that source failed. */
export interface JumlahKeputusanResponse {
  data: {
    absen: number | null;
    koreksi: number | null;
    pengajuan: number | null;
    ubah: number | null;
    profil: number | null;
    lembur: number | null;
    klaim: number | null;
    /** #427 phase 3: DW punches on a day without an assignment, waiting for HRD. Absent on old servers. */
    dw_dadakan?: number | null;
    /** #427 phase 4: DW attendance corrections waiting for HRD. Absent on old servers. */
    dw_koreksi?: number | null;
    /** Sum of the non-null kinds. */
    total: number;
  };
}

/** GET /hris/direktori: one active employee row for the crew directory (F17). */
export interface DirektoriKaryawanItem {
  id: string;
  nama: string;
  jabatan: string | null;
  divisi: string | null;
  /** Phone number from the login; null when empty. The only contact field crew can see. */
  noHp?: string | null;
}

// Payroll run approvals (parallel HR / Finance / Owner). Hand-written until
// the openapi snapshot carries them; consistent with laksamana-api
// HrisPayrollRunService.
export type PeranPersetujuan = 'hr' | 'finance' | 'owner';

/** One recorded approval: who, and when (unix seconds, unix ms or ISO text). */
export interface PersetujuanPeran {
  oleh: string;
  /** ISO 8601; null for a Finance approval given before parallel approval. */
  at: number | string | null;
}

export type PersetujuanRun = Record<PeranPersetujuan, PersetujuanPeran | null>;

/** Extra run-header fields next to the generated HrisPayrollRun shape. */
export interface HrisPayrollRunPersetujuan {
  persetujuan: PersetujuanRun;
  /** Roles the caller holds AND may still approve for this draft. */
  peran_saya: PeranPersetujuan[];
}

/** POST /hris/payroll/run/{bulan}/setuju: one call approves one role. */
export interface BodySetujuRun {
  peran: PeranPersetujuan;
  sidik: string;
}

/** POST /hris/payroll/run/{bulan}/kembalikan: voids every approval. */
export interface BodyKembalikanRun {
  catatan: string;
  peran?: PeranPersetujuan;
}

// F12 approval delegation (HR only, /hris/kelola/delegasi).
export type StatusDelegasi = 'AKTIF' | 'AKAN_DATANG' | 'SELESAI' | 'DIBATALKAN';

export interface Delegasi {
  id: string;
  /** Divisi kode (the Jadwal code of a shift Divisi). */
  divisi: string;
  divisi_id: string | null;
  divisi_nama: string;
  kepala_user_id: string;
  kepala_nama: string;
  wakil_user_id: string;
  wakil_nama: string;
  mulai: string;
  /** Inclusive, WIB. */
  sampai: string;
  alasan: string;
  status: StatusDelegasi;
  dibuat_oleh: string;
  dibatalkan_at: string | null;
  dibatalkan_oleh: string | null;
  alasan_batal: string | null;
  berubah: number;
}

export interface DelegasiCutiMendatang {
  jenis: string;
  dari: string;
  sampai: string;
}

export interface DelegasiKepala {
  user_id: string;
  nama: string;
  cuti_hari_ini: boolean;
  /** Approved leave inside the next 30 days. */
  cuti_mendatang: DelegasiCutiMendatang[];
}

/** GET /hris/kelola/delegasi/kepala: one row per active Divisi that has a head. */
export interface DelegasiDivisi {
  divisi: string;
  divisi_id: string | null;
  nama: string;
  jenis: string;
  kepala: DelegasiKepala[];
  delegasi_aktif: Delegasi[];
}

export interface DelegasiBody {
  divisi: string;
  kepala_user_id: string;
  wakil_user_id: string;
  mulai: string;
  sampai: string;
  alasan: string;
}

// Pekerja Harian (DW), GET /dw/overview and /dw/workers. Field names are the
// DW module's own (docs/api/dw.md in laksamana-api). `divisi` and `posisi`
// are CSV strings; the first value is the primary one. Phone, bank and
// payment fields are absent when the caller is neither HRD nor a division head.
export interface DwPekerja {
  id: string;
  nama: string;
  gender: string;
  area: string;
  divisi: string;
  posisi: string;
  skill: string;
  status: string;
  dibuatAt: number;
  terakhirKerja: string;
  kerjaBulanIni: number;
  hp?: string;
  bank?: string;
  bayarJenis?: string;
  bayarBank?: string;
  bayarNomor?: string;
  bayarNama?: string;
  catatan?: string;
  /** #427: HRIS login of this worker; sent to HRD only. */
  akun?: DwAkunRingkas;
}

/** HRIS login state of a Pekerja Harian (#427). */
export type StatusAkunDw = 'BELUM_ADA' | 'AKTIF' | 'NONAKTIF';

export interface DwAkunRingkas {
  ada: boolean;
  status: StatusAkunDw;
}

/** GET /hris/dw/{dwId}/akun (HRD): never carries the PIN. */
export interface DwAkunStatus extends DwAkunRingkas {
  /** `dw:<dwId>`: the DW is not an Office User. */
  principal_id: string | null;
  login: string | null;
  aktif: boolean;
  wajah_terdaftar: boolean;
}

/** A login just created or reset: the PIN is in this answer only. */
export interface DwAkunSiapBaru {
  baru: boolean;
  principal_id: string;
  login: string;
  pin: string;
  aktif: boolean;
}

/** POST /hris/dw/{dwId}/akun */
export interface DwAkunSiap extends DwAkunSiapBaru {
  status: DwAkunStatus;
}

/** POST /dw/workers answer: `akun` is the new login, or null with `akun_galat`. */
export interface DwSimpanHasil {
  saved: boolean;
  id: string;
  baru: boolean;
  akun?: DwAkunSiapBaru | null;
  akun_galat?: string;
}

/** Punch summary of one DW assignment; null on the assignment when no punch exists. */
export interface DwAbsenRingkas {
  masuk: string | null;
  pulang: string | null;
  lupa_pulang: boolean;
  masuk_status: string | null;
}

/** Who set `hadir`: the DW's own punch, a person, or nobody yet. */
export type DwHadirSumber = 'ABSEN' | 'MANUAL' | '';

/** Whether a DW may punch: `alasan` says why not. */
export interface DwAbsenStatus {
  aktif: boolean;
  alasan: '' | 'belum_aktif' | 'divisi';
  mulai: string;
}

/** The `absenDw` HRIS setting; empty `mulai` = off, empty `divisi` = every division. */
export interface AbsenDwSetting {
  mulai: '' | string;
  divisi: string[];
}

/** One approved shift of the caller (GET /hris/me/dw-jadwal). */
export interface DwJadwalSayaBaris {
  id: string;
  tgl: string;
  mulai: string;
  selesai: string;
  divisi: string;
  posisi: string;
  status: string;
  catatan: string;
  hadir?: string;
  hadir_nota?: string;
  hadir_sumber?: DwHadirSumber;
  absen?: DwAbsenRingkas | null;
}

/** One of today's assignments in GET /hris/me/today for a DW. */
export type DwAjuanHariIni = DwJadwalSayaBaris;

export interface DwJadwalSaya {
  dw_id: string;
  hari_ini: string;
  dari: string;
  sampai: string;
  shift?: ShiftHari | null;
  absen_dw?: DwAbsenStatus;
  rows: DwJadwalSayaBaris[];
  /** #427 phase 3: recent punches on days without an assignment. Absent on old servers. */
  dadakan?: DwDadakanSaya[];
}

export type DwDadakanStatus = 'MENUNGGU' | 'DISAHKAN' | 'DITOLAK';

/** A DW's own "dadakan" day: punched without an approved assignment (me/dw-jadwal, me/today). */
export interface DwDadakanSaya {
  tgl: string;
  masuk: string | null;
  pulang: string | null;
  status: DwDadakanStatus;
  catatan: string;
}

/** One punch of a dadakan row (GET /hris/dw/dadakan). */
export interface DwDadakanPunch {
  id: string;
  jam: string;
  status: string;
  dalam_area: boolean | null;
  jarak_m: number | null;
  wajah_cocok: boolean | null;
}

/** A shift the DW already holds on the dadakan day, a candidate to link. */
export interface DwDadakanAjuanHariItu {
  id: string;
  mulai: string;
  selesai: string;
  divisi: string;
  posisi: string;
  status: string;
  hadir: string;
}

/** One row of GET /hris/dw/dadakan. */
export interface DwDadakanBaris {
  key: string;
  dw_id: string;
  nama: string;
  hp: string | null;
  tgl: string;
  alasan: string;
  masuk: DwDadakanPunch | null;
  pulang: DwDadakanPunch | null;
  lupa_pulang: boolean;
  status: DwDadakanStatus;
  ajuan_id: string | null;
  ajuan_hari_itu: DwDadakanAjuanHariItu[];
  usulan: { mulai: string; selesai: string };
}

/** POST /hris/dw/dadakan/sahkan: link an existing assignment, or create an approved one. */
export type DwDadakanSahkanBody =
  | { dw_id: string; tgl: string; ajuan_id: string }
  | { dw_id: string; tgl: string; divisi: string; posisi: string; mulai: string; selesai: string; catatan?: string };

/** POST /hris/dw/dadakan/tolak. */
export interface DwDadakanTolakBody {
  dw_id: string;
  tgl: string;
  catatan: string;
}

export interface DwPeran {
  hrd: number;
  /** HRD or a Kelola Akses grant; missing on older servers. */
  ubahAbsen?: number;
  head: number;
  lihat: number;
  admin: number;
  nama: string;
  divisi: string[];
}

/** The DW setting blob (GET /dw/settings); only the parts HRIS reads. */
export interface DwSetting {
  tarif?: Record<string, number>;
  jam?: { n: string; m: string; s: string }[];
  posisiDivisi?: Record<string, string[]>;
  jamDasar?: number;
  jamBatas?: number;
  tambahanPanjang?: number;
}

/** One assignment (ajuan): one worker, one shift, one division. */
export interface DwAjuan {
  id: string;
  dwId: string;
  tgl: string;
  m: string;
  s: string;
  divisi: string;
  posisi: string;
  catatan: string;
  status: string;
  dibuatAt: number;
  dibuatOleh: string;
  hadir: string;
  hadirNota: string;
  hadirOleh: string;
  hadirAt: number;
  putusAt: number;
  putusOleh: string;
  putusNota: string;
  permintaanId: string;
  /** Phase 2: who set `hadir`, and the punch summary. Absent on servers before PR #430. */
  hadir_sumber?: DwHadirSumber;
  absen?: DwAbsenRingkas | null;
}

/** One request (permintaan): a head asks for `jumlah` people, HRD picks who. */
export interface DwPermintaan {
  id: string;
  divisi: string;
  tgl: string;
  m: string;
  s: string;
  posisi: string;
  jumlah: number;
  catatan: string;
  status: string;
  dibuatAt: number;
  dibuatOleh: string;
  diubahAt: number;
  diubahOleh: string;
  putusAt: number;
  putusOleh: string;
  putusNota: string;
  usulan: string[];
}

/** GET /dw/schedule row: an approved shift. */
export interface DwJadwalRow {
  id: string;
  dwId: string;
  nama: string;
  divisi: string;
  posisi: string;
  tgl: string;
  m: string;
  s: string;
  hadir?: string;
}

/** `error.details.bentrok` of a 409 `overlap` on POST /dw/assignments. */
export interface DwBentrok {
  nama?: string;
  tgl?: string;
  divisi?: string;
  posisi?: string;
  m?: string;
  s?: string;
  status?: string;
  lintasHari?: boolean;
}

export interface DwOverview {
  setting: DwSetting | null;
  pekerja: DwPekerja[];
  ajuan: DwAjuan[];
  permintaan: DwPermintaan[];
  peran: DwPeran;
}

/** Body of POST /dw/workers and PUT /dw/workers/{id} (PUT replaces the whole worker). */
export interface DwPekerjaBody {
  nama: string;
  hp: string;
  gender: string;
  area: string;
  bank: string;
  bayarJenis: string;
  bayarBank: string;
  bayarNomor: string;
  bayarNama: string;
  divisi: string[];
  posisi: string[];
  skill: string;
  status: string;
  catatan: string;
}

// ---- #427 phase 4: DW riwayat absen, upah mingguan, koreksi absen ----

export type DwHadirNilai = '' | 'HADIR' | 'TELAT' | 'ALFA';
export type DwKoreksiJenis = 'HADIR' | 'PULANG';
export type DwKoreksiStatus = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK' | 'DIBATALKAN';

/** The DW's own correction on one riwayat row. */
export interface DwRiwayatKoreksi {
  id: string;
  jenis: DwKoreksiJenis;
  status: DwKoreksiStatus;
}

/** One assignment day in GET /hris/me/dw-riwayat. `ajuan_id` is null on a dadakan-only day. */
export interface DwRiwayatBaris {
  ajuan_id: string | null;
  tgl: string;
  mulai: string;
  selesai: string;
  divisi: string;
  posisi: string;
  hadir: DwHadirNilai;
  hadir_sumber: DwHadirSumber;
  absen: { masuk: string | null; pulang: string | null; lupa_pulang: boolean } | null;
  dadakan: boolean;
  status_dadakan: DwDadakanStatus | null;
  koreksi: DwRiwayatKoreksi | null;
  boleh_koreksi: boolean;
}

export interface DwRiwayatRingkasan {
  shift: number;
  hadir: number;
  telat: number;
  alfa: number;
  belum: number;
  lupa_pulang: number;
  dadakan: number;
}

/** GET /hris/me/dw-riwayat?bulan=YYYY-MM */
export interface DwRiwayat {
  bulan: string;
  ringkasan: DwRiwayatRingkasan;
  rows: DwRiwayatBaris[];
}

export interface DwUpahRincian {
  ajuan_id: string;
  tgl: string;
  divisi: string;
  posisi: string;
  mulai: string;
  selesai: string;
  jam: number;
  /** Null until HR approves this shift's wage. */
  tarif: number | null;
  tambahan: number | null;
  jumlah: number | null;
  hadir: DwHadirNilai;
  dibayar: boolean;
  /** HR approved the wage (or the week is paid). Missing on older servers = shown. */
  disetujui?: boolean;
}

/** GET /hris/me/dw-upah?minggu=YYYY-MM-DD (any day of the week; Monday to Sunday). */
export interface DwUpah {
  minggu: { dari: string; sampai: string };
  /** Sum of approved paid shifts only. */
  total: number;
  shift_dibayar: number;
  /** Paid shifts whose amount still waits for HR approval. */
  menunggu_setuju?: number;
  rincian: DwUpahRincian[];
  status_bayar: 'BELUM' | 'LUNAS';
  catatan_bayar: string | null;
}

/** POST /hris/me/dw-koreksi */
export interface DwKoreksiBody {
  ajuan_id: string;
  jenis: DwKoreksiJenis;
  jam_masuk?: string;
  jam_pulang?: string;
  alasan: string;
  /** Evidence photo, JPEG base64. */
  foto?: string;
}

/** One row of GET /hris/me/dw-koreksi. */
export interface DwKoreksiSaya {
  id: string;
  ada_foto?: boolean;
  ajuan_id: string;
  tgl: string;
  jenis: DwKoreksiJenis;
  jam_masuk: string | null;
  jam_pulang: string | null;
  alasan: string;
  status: DwKoreksiStatus;
  catatan_hrd: string | null;
  dibuat: string;
}

/** One row of GET /hris/dw/koreksi (HRD): the request plus the assignment it is about. */
export interface DwKoreksiBaris extends DwKoreksiSaya {
  nama: string;
  dw_id?: string;
  mulai: string;
  selesai: string;
  divisi: string;
  posisi: string;
  hadir: DwHadirNilai;
  absen: { masuk: string | null; pulang: string | null; lupa_pulang?: boolean } | null;
}

/** POST /hris/dw/koreksi/{id}/putus */
export interface DwKoreksiPutusBody {
  keputusan: 'SETUJU' | 'TOLAK';
  catatan: string;
}

// --- Rekrutmen Fase 4: website karir ---------------------------------------
// Hand-written from docs/superpowers/plans/2026-11-21-rekrutmen-fase-4.md
// (sections C and D). `pnpm gen:api` will replace these once openapi.json has them.

/** WEBSITE = listed on the career site; LINK = reachable only by its link. */
export type TampilLowongan = 'WEBSITE' | 'LINK';

export type WaktuKerjaKarir = 'PAGI' | 'SORE' | 'MALAM' | 'BERGANTIAN';

/** Snapshot of the applicant's answers on the public form. */
export interface FormulirKarir {
  pengalaman_lama?: string | null;
  pengalaman?: string | null;
  kesiapan?: string | null;
  ketersediaan_slot?: string[] | null;
  ketersediaan?: string | null;
  email?: string | null;
  kontak_baru?: string | null;
}

export interface PersetujuanKarirLamaran {
  jenis: 'REKRUTMEN' | 'SIMPAN';
  versi: number;
  setuju: boolean;
  waktu: number;
}

export type TujuanUndanganKarir = 'LAMAR' | 'LENGKAPI';
export type StatusUndanganKarir = 'MENUNGGU' | 'TERPAKAI' | 'DICABUT';

export interface UndanganKarir {
  id: string;
  tujuan: TujuanUndanganKarir;
  lowongan_id: string | null;
  lowongan_posisi: string | null;
  lamaran_id: string | null;
  status: StatusUndanganKarir;
  dibuat_oleh: string;
  created_at: number | string;
  terpakai_at: number | string | null;
  dicabut_at: number | string | null;
}

/** POST /hris/karir/undangan: the full link is returned only in this response. */
export interface UndanganKarirBaru extends UndanganKarir {
  url: string;
  wa_url: string;
}

export interface BuatUndanganKarir {
  tujuan: TujuanUndanganKarir;
  kandidat_id: string;
  lowongan_id?: string;
  lamaran_id?: string;
}

export interface PersetujuanKarirSetting {
  versi: number;
  rekrutmen: string;
  simpan: string;
}

export interface RingkasKarir { lamaran_baru: number }

/** `TIDAK_SYARAT`: the CV clearly fails a must-have of the vacancy. */
export type KelompokCv = 'POTENSIAL' | 'PERLU_DICEK' | 'KURANG_COCOK' | 'TIDAK_SYARAT';
export type StatusKriteriaCv = 'TERPENUHI' | 'SEBAGIAN' | 'TIDAK_TERLIHAT' | 'BERTENTANGAN';

/** How one CV fits one vacancy, from the AI reading. */
export interface CocokLowongan {
  lowongan_id: string;
  posisi: string;
  /** The vacancy is still open. */
  buka: boolean;
  kelompok: KelompokCv;
  skor: number;
  /** `kutipan` is copied from the CV, null when the CV does not mention it. `alasan`: why the agent chose this status. */
  kriteria: Array<{ teks: string; status: StatusKriteriaCv; kutipan: string | null; wajib?: boolean; alasan?: string }>;
  /** The position or the criteria changed after this reading. */
  usang: boolean;
}

/** AI reading of one CV against the vacancies HR ticked, best fit first. */
export interface AnalisaCv {
  cocok: CocokLowongan[];
  ringkasan: string;
  kekuatan: string[];
  perlu_digali: string[];
  pertanyaan: string[];
  model: string;
  oleh: string;
  waktu: number;
  /** The CV changed after this reading. */
  usang: boolean;
}

/** What the recruitment agent reads: `GET /hris/lamaran/{id}/analisa/bahan`. */
export interface BahanAnalisa {
  lamaran_id: string;
  sidik: string;
  /** Without name, contact, address or birth data. */
  teks_cv: string;
  lowongan: Array<{
    lowongan_id: string;
    posisi: string;
    tugas: string;
    sidik: string;
    kriteria: Array<{ no: number; teks: string; wajib: boolean }>;
  }>;
}

/** Quick screening of one applicant for one vacancy: rules only, no AI. */
export interface SaringCepat {
  lowongan_id: string;
  posisi: string;
  skor: number;
  maks: number;
  /** False when neither the form nor the CV says anything about past work. */
  cukup: boolean;
  /** Has done the work of this vacancy, or work HR named as related. */
  kena_posisi?: boolean;
  rincian: Array<{ bagian: string; nilai: number; maks: number; alasan: string }>;
  syarat: Array<{ syarat: string; status: 'TERPENUHI' | 'TIDAK' | 'BELUM_JELAS'; alasan: string }>;
}

/** Something HR should check before calling this person. */
export interface TandaPelamar {
  kode: 'DOMISILI' | 'LAMARAN_LAMA' | 'TIDAK_HADIR' | 'PERNAH_DIUNDANG' | 'HP_DOBEL' | 'KARYAWAN';
  alasan: string;
}

export type PendidikanMin = 'SMP' | 'SMA/SMK' | 'D3' | 'S1' | 'S2';

/** What the quick screening of a vacancy looks for. */
export interface PengaturanSaring {
  kata_cocok: string[];
  kata_berkaitan: string[];
  pendidikan_min: PendidikanMin | null;
  kota: string;
  wajib_domisili: boolean;
  /** `kata_cocok` still comes from the position title; HR has set none. */
  bawaan?: boolean;
}

/** Result of `POST /hris/rekrutmen/calon/pipeline` and `/calon/arsip`. */
export interface CalonDipindah {
  dipindah: string[];
  gagal: Array<{ lamaran_id: string; nama: string; alasan: string }>;
}

/** One person on the Analisa CV page: their newest application that has a CV. */
export interface BarisAnalisaCv {
  lamaran_id: string;
  kandidat_id: string;
  nama: string;
  /** Null while the CV is kept for a later vacancy. */
  posisi: string | null;
  /** The vacancy is a CV folder, not a position. */
  kumpulan?: boolean;
  tahap: TahapLamaran;
  sumber: SumberLamaran;
  dibuat: number | null;
  /** False for a photo or a scan. */
  cv_terbaca: boolean;
  ada_cv?: boolean;
  berubah?: number;
  /** Every application of this person. */
  terdaftar: Array<{ lowongan_id: string | null; lamaran_id: string; tahap: TahapLamaran }>;
  analisa: AnalisaCv | null;
  /** For the vacancy filtered by, else the one applied for, else the best of the open ones. */
  saring?: SaringCepat | null;
  tanda?: TandaPelamar[];
  /** The tab this person is under, and why. A label only. */
  kelompok?: KelompokCalon;
  alasan_kelompok?: string;
}

/** POTENSIAL: relevant experience, no vacancy that fits. BELUM_PASTI: too little to say, or in between. */
export type KelompokCalon = 'COCOK' | 'POTENSIAL' | 'BELUM_PASTI' | 'BELUM_COCOK';

export interface MetaAnalisaCv {
  halaman: number;
  per_halaman: number;
  total: number;
  /** Open vacancies; one with `kriteria` 0 cannot be compared, `kumpulan` is a CV folder. */
  lowongan: Array<{ id: string; posisi: string; divisi: string | null; kriteria: number; kumpulan?: boolean }>;
  maks_lowongan: number;
  /** Applicants still being screened whose CV fails a must-have. */
  gugur: number;
  /** With `sumber=CALON`: how many are under each tab. */
  kelompok?: Record<KelompokCalon, number> | null;
  ai: { aktif: boolean; terpakai: number; batas: number };
}

/** Result of `POST /hris/rekrutmen/analisa-cv/arsip`: Lamaran ids archived, and how many were left alone. */
export interface ArsipCv {
  diarsipkan: string[];
  dilewati: number;
}

/** Result of `POST /hris/rekrutmen/scan-cv`; nothing is stored by that call. */
export interface PindaiCv {
  teks_terbaca: boolean;
  catatan: string;
  kontak: {
    nama: string | null;
    hp: string | null;
    email: string | null;
    domisili: string | null;
  };
  cocok: {
    persen: number;
    ditemukan: string[];
    belum: string[];
  } | null;
}
