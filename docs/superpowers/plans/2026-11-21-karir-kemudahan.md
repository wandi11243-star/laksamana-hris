# Website karir: kemudahan pelamar, pekerja harian, dan HR

Ditulis 21 November 2026, lanjutan `2026-11-21-rekrutmen-fase-4.md` (fase 4 sudah live).
Kontrak bersama tiga pekerjaan paralel: API (`laksamana-api`), website (`laksamana-karir`),
HRIS Kelola (`laksamana-hris`). Kalau berbeda dengan dokumen fase 4, berkas ini yang berlaku.

Tujuan: pelamar mengisi formulir dari HP dengan sesedikit mungkin mengetik, pekerja harian
bisa mendaftar kapan saja, HR lebih sedikit kerja ulang. QR code tidak termasuk.

## 1. Formulir: pilihan sekali tap (API + website + HRIS)

Field baru di `POST /karir/lamaran` dan `POST /karir/undangan/{token}` (multipart):

- `pengalaman_lama` (wajib untuk LAMAR; opsional untuk LENGKAPI): salah satu
  `BELUM` (Belum pernah), `KURANG_1` (Kurang dari 1 tahun), `SATU_TIGA` (1–3 tahun),
  `LEBIH_3` (Lebih dari 3 tahun). Nilai lain → 422 dengan pesan di `details.fields.pengalaman_lama`.
- `pengalaman` menjadi **opsional** (≤1000), label di website "Ceritakan singkat (opsional)".
- `kesiapan` (KARYAWAN, wajib): salah satu `SEGERA`, `SEMINGGU`, `DUA_MINGGU`, `BULAN_DEPAN`.
  Teks bebas lama (≤200) tetap diterima supaya klien lama tidak rusak, disimpan apa adanya.
- `ketersediaan_slot` (PEKERJA_HARIAN, wajib ≥1): dikirim berulang (`ketersediaan_slot[]=SEN_PAGI`)
  atau satu string dipisah koma. Nilai = `{HARI}_{SHIFT}`, HARI ∈ `SEN SEL RAB KAM JUM SAB MIN`,
  SHIFT ∈ `PAGI SORE MALAM`. Duplikat dibuang, urutan dirapikan (hari lalu shift).
- `ketersediaan` (teks) menjadi **opsional** catatan (≤300).

Disimpan di `hris_lamaran.formulir`: `pengalaman_lama`, `pengalaman` (bisa null), `kesiapan`,
`ketersediaan_slot` (array), `ketersediaan` (catatan), selain field yang sudah ada. Tidak ada
kolom baru. HR menampilkan label Indonesia dari kode (tabel di atas); kode tak dikenal tampil apa adanya.

## 2. CV boleh foto (API + website + HRIS)

- CV diterima bila isi berkas (magic bytes) adalah PDF (`%PDF`), JPEG (`FF D8 FF`), PNG
  (`89 50 4E 47`), atau WEBP (`RIFF....WEBP`). Maks 5 MB. Selain itu 422 "CV harus berupa PDF atau foto (JPG, PNG)."
- Disimpan privat seperti sekarang, dengan ekstensi/mime yang benar. Unduh CV di HR
  (`GET /hris/lamaran/{id}/cv`) mengirim `Content-Type` sesuai jenis berkas, `inline`.
- Ekstraksi teks hanya untuk PDF; foto tidak diekstraksi (teks_cv null), lamaran tetap tersimpan.
- `bentukLamaran`/detail HR menambah `cv_jenis`: `PDF` | `GAMBAR` | null.
- Website: tombol "Pilih file atau foto CV" (input `accept="application/pdf,image/jpeg,image/png,image/webp"`,
  tanpa `capture` supaya galeri tetap bisa). Foto lebih dari 5 MB **dikecilkan di browser** (canvas,
  sisi terpanjang 2000 px, JPEG kualitas 0.85) sebelum dikirim; PDF lebih dari 5 MB tetap ditolak
  dengan pesan ramah. Tampilkan nama berkas dan pratinjau kecil bila gambar, plus tombol "Ganti".

## 3. Isian tersimpan otomatis (website saja)

- Formulir menyimpan isian ke `localStorage` (kunci per lowongan / token undangan) setiap
  perubahan (debounce 500 ms). Yang disimpan: isian teks, pilihan, slot. **Tidak** menyimpan CV,
  centang persetujuan, honeypot, `mulai_ms`.
- Saat dibuka lagi, isian dipulihkan dengan pemberitahuan kecil "Isian sebelumnya dipulihkan" +
  tombol "Kosongkan". Dihapus setelah kiriman berhasil. Semua akses `localStorage` dibungkus try/catch.

## 4. Tombol Lamar menempel di HP (website saja)

Di halaman detail lowongan terbuka, pada layar < 768 px tampil bilah bawah tetap berisi posisi
singkat + tombol "Lamar posisi ini" (≥ 48 px), dengan `padding-bottom: env(safe-area-inset-bottom)`.
Konten halaman diberi ruang bawah agar tidak tertutup. Tidak tampil bila lowongan tutup.

## 5. Cek status lamaran (API + website)

- `POST /karir/status` (JSON atau form): `nomor_bukti`, `hp`. Rate limit `karir-undangan`
  (30/menit/IP) + 10 percobaan gagal/jam/IP (kelebihan → 429 `terlalu_sering`).
- Cocok bila `nomor_bukti` ada dan `hp_hash` kandidat lamaran itu = hash `hp` yang dinormalisasi.
  Tidak cocok → 404 `tidak_ditemukan` ("Nomor bukti atau nomor WhatsApp tidak cocok."), sama untuk semua kasus.
- Respons: `{ data: { nomor_bukti, posisi, dikirim (ISO), status, keterangan } }` dengan
  `status` ∈ `DITERIMA` (tahap BARU: "Lamaran sudah diterima HR dan menunggu ditinjau."),
  `DIPROSES` (tahap aktif lain: "Lamaranmu sedang diproses. HR akan menghubungi lewat WhatsApp."),
  `SELESAI` (sudah diputus apa pun hasilnya: "Proses seleksi untuk lamaran ini sudah selesai. Terima kasih sudah melamar.").
  Jangan pernah mengungkap ditolak/diterima, nama, atau catatan HR. Header `no-store`, `no-referrer`.
- Website: halaman `/status` (formulir dua isian, `noindex`), tautan dari footer, dari halaman
  terkirim ("Cek status lamaran nanti di …"), dan nomor bukti terisi otomatis bila datang dari halaman terkirim.

## 6. Ketersediaan pekerja harian: kisi hari × shift (website + HRIS)

- Website: kisi 7 baris (Sen–Min) × 3 kolom (Pagi/Sore/Malam) berupa tombol toggle besar
  (≥ 44 px, `aria-pressed`), plus pintasan "Semua malam", "Akhir pekan", "Kosongkan". Di HP tetap
  muat 390 px tanpa gulir samping. Catatan teks opsional di bawahnya.
- HRIS detail lamaran: kisi baca-saja yang sama (centang/kosong) dari `formulir.ketersediaan_slot`.

## 7. Daftar jadi pekerja harian kapan saja (API + website + HRIS)

- Setelan baru `karirPoolDw`: `lowongan_id` sebuah lowongan PEKERJA_HARIAN, atau null. HR memilihnya
  di Pengaturan Rekrutmen → Website karir ("Lowongan untuk pendaftaran pekerja harian", pilihan
  dari lowongan PH yang BUKA). API menolak (422) lowongan yang bukan PH.
- `GET /karir/lowongan` menambah `pool_dw: { slug, posisi } | null` (hanya bila lowongan itu masih terbuka publik
  atau hanya-link dan belum lewat tanggal; slug yang dikirim adalah slug yang bisa dibuka, termasuk `-kode` bila LINK).
- Website: kartu "Mau kerja harian di event dan akhir pekan?" di beranda (di atas daftar, dan di
  keadaan kosong) menuju halaman `/pekerja-harian` yang menjelaskan singkat lalu tombol ke formulir
  lowongan pool itu. Bila `pool_dw` null, kartu dan halaman tidak tampil (halaman → 404).

## 8. Duplikat lowongan (API + HRIS)

- `POST /hris/lowongan/{id}/duplikat` (HR) → lowongan baru status `DRAF` menyalin posisi, divisi,
  jenis_kerja, jumlah, biaya_per_orang, deskripsi, kriteria, dan semua isian publik (tentang_peran,
  tanggung_jawab, kualifikasi_publik, waktu_kerja, usia_min, tampil). **Tidak** menyalin slug,
  kode_link, terbit_at/oleh, tutup_tgl, permintaan_id (bila kolom wajib, pakai milik sumber). Audit `lowongan_diduplikat`.
- HRIS: tombol "Duplikat" di lowongan (semua status), membuka draf baru.

## 9. Pemberitahuan lamaran baru (API + HRIS)

- `HrisPerhatianService` menambah item untuk HR (yang punya akses rekrutmen): "N lamaran baru dari
  website belum ditinjau" bila ada lamaran `sumber = WEBSITE` tahap `BARU`; tautan ke daftar lamaran
  terfilter (`/kelola/rekrutmen/lamaran?tahap=BARU&sumber=WEBSITE` atau padanan yang ada).
- `GET /hris/karir/ringkas` (HR) → `{ lamaran_baru: int }` untuk lencana angka di menu Rekrutmen HRIS.
- Ringkasan harian lewat WA **tidak** dikerjakan: belum ada pengirim WA di sistem.

## 10. Asal pelamar per lowongan (API + HRIS)

- `bentukLowongan` (HR) menambah `asal_hitung`: objek `{ "<asal>": jumlah }` dari lamaran
  `sumber = WEBSITE` lowongan itu; `asal` null dihitung sebagai `"langsung"`. Satu query terkelompok
  untuk seluruh daftar (hindari N+1).
- HRIS: di kartu/detail lowongan tampil baris kecil "Asal pelamar: WhatsApp 12 · Instagram 30 · Langsung 5"
  (label lewat `labelAsalKarir`).

## Uji

Agen tidak menjalankan tes/build. Orkestrator menjalankan di akhir: Pest `tests/Feature/Hris --filter=Karir`
(agen API menambah tes untuk butir 1, 2, 5, 7, 8, 9, 10), typecheck/lint/vitest HRIS, lint/typecheck/build
website + uji ujung ke ujung lokal (API lokal + website, CV PDF dan foto palsu).
