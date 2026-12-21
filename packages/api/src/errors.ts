// Maps backend error codes to human Indonesian messages.
const MESSAGES: Record<string, string> = {
  unauthenticated: 'Sesi berakhir. Silakan masuk lagi.',
  timeout: 'Server terlalu lama menjawab. Periksa koneksi lalu coba lagi.',
  module_not_granted: 'Akun ini tidak punya akses HRIS.',
  not_found: 'Data tidak ditemukan.',
  validation_failed: 'Periksa kembali isian formulir.',
  version_conflict: 'Data sudah diubah orang lain. Muat ulang lalu coba lagi.',
  sidik_berubah: 'Draf berubah sejak Anda membukanya. Halaman sudah dimuat ulang; periksa angkanya lalu setujui lagi.',
  version_required: 'Versi data wajib disertakan.',
  already_enrolled: 'Wajah sudah terdaftar. Minta reset ke HR bila ingin daftar ulang.',
  sudah_diputus: 'Clock out tanggal ini sudah diputus HR. Ajukan koreksi absen kalau perlu diubah.',
  already_decided: 'Absen ini sudah diputus. Muat ulang untuk melihat status terbaru.',
  wajah_milik_orang_lain: 'Wajah ini cocok dengan karyawan lain. Hubungi HR.',
  wajah_tidak_cocok: 'Wajah tidak cocok dengan yang terdaftar. Minta HR mereset bila wajahmu berubah.',
  wajah_lengkap: 'Wajah sudah lengkap (3 foto). Minta HR mereset bila wajahmu berubah.',
  wajah_sudah_terdaftar: 'Wajah sudah terdaftar. Minta reset ke HR bila ingin daftar ulang.',
  terlalu_sering: 'Terlalu sering. Tunggu sebentar lalu coba lagi.',
  too_many_attempts: 'PIN salah 5 kali. Akun dikunci 15 menit; coba lagi nanti atau minta bantuan HR.',
  saldo_kurang: 'Saldo tidak cukup untuk pengajuan ini.',
  antrean_penuh: 'Masih ada antrean yang menunggu di periode ini.',
  tidak_ada_perubahan: 'Tidak ada perubahan: nilai sama dengan data saat ini.',
  profil_berubah: 'Data profil sudah berubah. Muat ulang lalu coba lagi.',
  sudah_menunggu: 'Masih ada pengajuan aktif. Batalkan dulu sebelum mengajukan lagi.',
  idempotency_bentrok: 'Kunci ini sudah dipakai pengajuan lain. Pakai kunci baru.',
  kontak_berubah: 'Kontak sudah berubah dari sumber lain. Tinjau nilai terkini.',
  karyawan_nonaktif: 'Profil hanya untuk karyawan aktif.',
  sudah_final: 'Pengajuan ini sudah final.',
  sudah_diproses: 'Pengajuan ini sudah diproses; hanya bisa dicoba terapkan ulang.',
  email_tak_tersimpan: 'Email tidak tersimpan di akun. Minta admin menyiapkan kolomnya lalu coba lagi.',
  terap_gagal: 'Perubahan disetujui tetapi gagal tersimpan. Buka lagi untuk coba lagi.',
  tanpa_jadwal: 'Tanggal itu belum dijadwalkan. Ubah shift hanya untuk tanggal yang sudah dijadwalkan.',
  tanggal_lewat: 'Tanggal kerja sudah lewat. Hubungi HR untuk perubahan tanggal lampau.',
  tanggal_masa_depan: 'Koreksi hanya untuk tanggal yang sudah lewat.',
  terlalu_lama: 'Koreksi maksimal 7 hari ke belakang. Hubungi HR untuk tanggal yang lebih lama.',
  shift_mulai: 'Shift asal sudah mulai. Hubungi HR untuk perubahan setelah shift berjalan.',
  sudah_ada_ketukan: 'Tanggal itu sudah ada ketukan absen. Hubungi HR.',
  sel_berubah: 'Sel jadwal sudah berubah dari sumber lain. Tinjau nilai terkini sebelum memutus.',
  shift_tak_tersedia: 'Shift tujuan sudah tidak tersedia.',
  email_taken: 'Email sudah dipakai akun lain.',
  bad_email: 'Format email tidak valid.',
  bad_no_hp: 'No. HP maksimal 32 karakter.',
  kontrak_dikelola: 'Status kerja dan tanggal akhir diatur lewat tab Kontrak karena karyawan ini sudah punya data kontrak.',
  kontrak_tumpang_tindih: 'Tanggal kontrak bertumpuk dengan kontrak lain karyawan ini. Ubah tanggal mulai atau akhir.',
  kontrak_dibatalkan: 'Kontrak ini sudah dibatalkan dan tidak bisa diubah.',
  berkas_tipe_salah: 'Berkas harus PDF, JPEG, atau PNG.',
  berkas_terlalu_besar: 'Berkas terlalu besar. Maksimal 10 MB.',
  berkas_tidak_valid: 'Berkas tidak bisa dibaca. Pilih berkas lain.',
  berkas_gagal_unggah: 'Berkas gagal diunggah. Coba lagi.',
  berkas_wajib: 'Pilih berkas yang akan diunggah.',
  bukan_kepala_divisi: 'Orang ini bukan Kepala Divisi tersebut lagi. Muat ulang daftar kepala.',
  delegasi_tumpang_tindih: 'Kepala ini sudah punya delegasi yang tumpang tindih dengan periode itu. Batalkan atau ubah tanggalnya.',
  delegasi_dibatalkan: 'Delegasi ini sudah dibatalkan.',
  forbidden: 'Anda tidak berhak melakukan aksi ini.',
};

const QUEUE_REASONS: Record<string, string> = {
  LUAR_AREA: 'di luar area absen',
  TANPA_SHIFT: 'tidak ada jadwal shift hari ini',
  HARI_LIBUR: 'hari libur',
  LUAR_SHIFT: 'di luar jam shift',
  WAJAH: 'kecocokan wajah rendah',
  WAJAH_KOSONG: 'data wajah belum terdaftar',
  TANPA_MASUK: 'pulang tanpa absen masuk',
};

const CURIGA_LABEL: Record<string, string> = {
  KOORDINAT_SAMA: 'Koordinat sama dengan absen sebelumnya',
  TITIK_PUSAT: 'Tepat di titik pusat lokasi',
  AKURASI_JANGGAL: 'Akurasi janggal',
  KOORDINAT_KEMBAR: 'Koordinat sama dengan orang lain',
};

// A 403 carries the server's specific reason (own punch, other division,
// HR only), and terlalu_lama carries the configured day limit and filing kind,
// so the server's message wins over the generic fallback.
const SERVER_FIRST = new Set(['forbidden', 'terlalu_lama']);

export function pesanError(code: string, fallback?: string): string {
  if (SERVER_FIRST.has(code) && fallback) return fallback;
  return MESSAGES[code] ?? fallback ?? 'Terjadi kesalahan. Coba lagi.';
}

export function humanAlasan(codes: string[]): string {
  if (codes.length === 0) return '';
  return codes.map((c) => QUEUE_REASONS[c] ?? c).join(', ');
}

// Server suspicion flags are never queue reasons; HR readers only.
export function labelCuriga(kode: string): string {
  return CURIGA_LABEL[kode] ?? kode;
}

export function humanCuriga(codes: string[] | undefined): string {
  if (!codes || codes.length === 0) return '';
  return codes.map(labelCuriga).join(', ');
}
