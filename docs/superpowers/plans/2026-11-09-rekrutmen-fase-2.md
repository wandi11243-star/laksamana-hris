# Rencana rekrutmen Fase 2: Kandidat, Lamaran, dan Arsip Kandidat

Status: **disetujui owner 2026-11-09** (arah layar A, jawaban §4). Belum ada kode. Repo: `laksamana-api` dan `laksamana-hris`.
Gambar alur dan mockup layar: `docs/mockup/rekrutmen-fase-2.html`.

Bahan: ADR-0013, rencana Fase 1, inventaris kode Pelamar lama (Gemini 3.8 Flash), rancangan
alur (GPT-6 Sol). Keduanya sudah dicocokkan dengan kode oleh Claude; bagian yang disederhanakan
ditandai di §11.

## 1. Tujuan

HR bisa mencatat setiap orang yang melamar (dari WA, datang langsung, rujukan), menggeser
lamarannya per tahap, menolak dengan alasan, dan mencari lagi orang itu di Arsip Kandidat untuk
lowongan berikutnya. Semua bisa dikerjakan dari HP. Kepala Divisi hanya melihat apakah
permintaannya sudah terisi.

Selesai Fase 2, HR sudah bisa memakai rekrutmen sungguhan tanpa menunggu website (Fase 4) dan AI
(Fase 5).

## 2. Prinsip

1. **Kandidat = satu orang, Lamaran = orang itu melamar satu lowongan.** HR mencari kandidat
   lewat nama. Nomor HP wajib dan dipakai untuk memperingatkan kemungkinan data kembar, tapi
   boleh dipakai bersama oleh dua kandidat (P10).
2. **Satu tindakan, satu tombol.** HR tidak perlu tahu kode tahap. Tombol berbunyi
   "Lanjut ke Wawancara", "Tolak", "Tandai diterima".
3. **Penolakan berlaku untuk satu lamaran saja.** Orangnya tetap di Arsip.
4. **AI tidak ada di Fase 2.** Tombol "Nilai dengan AI" disembunyikan, endpoint lama dimatikan,
   dan tidak ada yang memindah tahap selain HR.
5. **Diterima di Fase 2 hanya penanda.** Pembuatan data karyawan atau masuk pool DW dikerjakan
   Fase 3. Tidak ada draft User yang dibuat lagi.
6. Tabel `hris_pelamar` lama dibiarkan (kosong di produksi), tidak dipakai, dan dibersihkan di
   migrasi terpisah setelah Fase 2 stabil.

## 3. Keputusan yang sudah berlaku

Arah layar **A** dipilih owner: daftar seperti layar Kebutuhan, satu tombol tindakan per baris,
detail di panel kanan (desktop) atau halaman sendiri (HP).

Dari Fase 1 dan brainstorm: hanya HR (dan superadmin) yang melihat kandidat; Kepala Divisi tidak
melihat kandidat, biaya, atau wawancara; cakupan Karyawan dan Pekerja Harian; CV tidak wajib;
Arsip bisa difilter dengan retensi yang diatur; pelamar lama tidak diimpor; halaman ramah HR.

## 4. Keputusan owner (dijawab 2026-11-09)

| # | Pertanyaan | Keputusan |
|---|---|---|
| P1 | Urutan tahap | **Baru → Disaring → Wawancara → Ditawari → Diterima**, plus **Ditolak** dan **Mundur**. Untuk Pekerja Harian, "Wawancara" juga berarti coba kerja. |
| P2 | Melompat tahap | **Boleh maju ke tahap mana saja**, tidak boleh mundur. Salah klik diperbaiki lewat "Batalkan keputusan" dengan alasan. |
| P3 | Status Mundur | **Ya, terpisah** dari Ditolak. |
| P4 | Alasan tolak awal | Tidak sesuai kebutuhan · Kuota sudah penuh · Tidak bisa dihubungi · Tidak datang wawancara · Gaji/jadwal tidak cocok · Lainnya (wajib catatan). Bisa diubah di Pengaturan. |
| P5 | Retensi | **12 bulan untuk semua kandidat**, dihitung dari aktivitas lamaran terakhir. Kandidat dengan lamaran berjalan tidak dihapus otomatis. Angka bisa diubah di Pengaturan; perubahan hanya berlaku ke depan. |
| P6 | Diterima melebihi kuota | **Boleh, dengan peringatan.** HR harus menekan "Tetap terima" pada peringatan "Barista sudah terisi 3 dari 3". Tercatat di audit. |
| P7 | Lamaran ke lowongan Draf | **Boleh.** Lowongan Tutup tidak menerima lamaran baru. |
| P8 | Lamaran berjalan saat lowongan ditutup | **HR memilih lewat centang** "Tolak semua lamaran yang masih berjalan dengan alasan Kuota sudah penuh". |
| P9 | Yang dilihat Kepala Divisi | **Sedang dicari / Terisi 1 dari 3 / Terpenuhi / Ditutup.** Tanpa nama, tahap, biaya. Bila lewat kuota tetap tampil "Terpenuhi". |
| P10 | Nomor HP | **Wajib, boleh dipakai bersama** dua kandidat (mis. nomor keluarga). Sistem memperingatkan, HR yang memutuskan. |
| P11 | CV dari lamaran lama | **Disalin otomatis** ke lamaran baru orang yang sama. HR bisa mengganti atau melepasnya di formulir. |
| P12 | Hapus kandidat manual | **HR, dengan alasan** dan konfirmasi ketik nama. Menghapus CV, lamaran, riwayat. Audit hanya id dan alasan. |
| P13 | Tombol Hubungi via WA | **Ya, di Fase 2.** Template pesan di Fase 3. |

## 5. Siapa melakukan apa

| Peran | Bisa |
|---|---|
| HR (daftar `hr` di Pengaturan) dan Admin Modul HRIS | Semua aksi kandidat, lamaran, Arsip, hapus kandidat. |
| Admin Modul HRIS | Plus mengubah setelan retensi, alasan tolak, dan daftar tag. |
| Superadmin | Sama seperti HR, tercatat di audit. |
| Penyetuju Rekrutmen (bukan HR) | Tetap hanya menyetujui Permintaan Tenaga. Tidak melihat kandidat. |
| Kepala Divisi | Label pemenuhan di Permintaan Tenaga miliknya (P9). Semua endpoint kandidat/lamaran 403. |

## 6. Alur pengguna

### A. HR mencatat lamaran baru

1. Rekrutmen → tab **Lamaran** → pilih lowongan → **Tambah lamaran**. (Dari Arsip juga bisa,
   lihat D.)
2. HR mengetik **nama** (atau nomor HP) di satu kotak cari. Hasil dari Arsip muncul saat
   mengetik: nama, nomor tersamar (`0811 •••• 3210`), lamaran terakhir dan hasilnya.
3. **Orangnya ada di hasil** → **Pilih** → isi sumber, CV, catatan → **Simpan**.
4. **Tidak ada** → **+ Orang baru bernama "…"** → nama sudah terisi, lalu isi nomor HP (wajib),
   sumber (WA, Datang langsung, Rujukan, Media sosial, Lainnya), domisili dan email opsional,
   CV opsional, catatan opsional → **Simpan**. Kandidat dan lamaran dibuat bersamaan dengan
   tahap **Baru**.
5. **Jaring pengaman nomor HP.** Saat menyimpan orang baru, sistem menormalkan nomor
   (`0812…`, `62812…`, `+62 812…` → `+62812…`). Kalau nomor itu sudah dipakai kandidat lain
   (misal namanya diketik beda: "Agus S." vs "Agus Setiawan"), muncul "Nomor ini juga dipakai
   Agus Setiawan. Orang yang sama?" dengan dua tombol: **Ya, pakai data itu** dan **Bukan, tetap
   buat baru** (P10).
   Kalau kandidat lama dipilih dan punya CV, CV terakhirnya otomatis ikut ke lamaran baru, dan HR
   bisa menggantinya atau melepasnya (P11).
6. **Orang ini sudah melamar lowongan yang sama** → pesan "Sudah tercatat di lowongan ini" dengan
   tombol **Buka lamarannya**. Tidak ada lamaran ganda.
7. Selesai → kartu baru muncul di kolom Baru.

### B. HR menyaring dan menggeser tahap

1. **Daftar lamaran, bukan kanban** (owner menolak kanban). Polanya sama dengan layar
   Kebutuhan yang sudah dikenal HR: chip lowongan (Semua/Barista/…), kartu tindakan di atas
   ("4 lamaran baru belum dicek" → Cek sekarang), pil tahap ber-angka, lalu tabel (desktop) atau
   kartu (HP) dengan **satu tombol tindakan berikutnya per baris**: Saring → Ajak wawancara →
   Tawarkan → Tandai diterima. Lamaran yang sudah selesai dikumpulkan di pil "Selesai".
2. Baris menampilkan nama, posisi dan jenis kerja, sumber, umur lamaran ("3 hari lalu"), lencana
   tahap.
3. Tekan nama → **detail**. Di HP halaman sendiri, di desktop panel di kanan daftar: tombol WA, tahap sekarang, tombol tahap berikutnya, tombol
   Tolak, menu "Pindah ke…" untuk melompat maju (P2), catatan, CV (lihat/unduh), lamaran lain
   orang ini, riwayat tahap.
4. Simpan mengirim `berubah`. Kalau HR lain baru saja mengubah lamaran itu, muncul "Lamaran ini
   baru diubah oleh orang lain" dan lembar dimuat ulang.

### C. Menolak atau mencatat mundur

Tombol **Tolak** → pilih alasan (wajib), catatan opsional (wajib untuk Lainnya) → konfirmasi yang
menyebut lowongannya: "Tolak lamaran Rina untuk Barista? Rina tetap ada di Arsip." **Mundur**
ada di menu yang sama dengan catatan singkat.

### D. Menarik kandidat dari Arsip

Arsip → cari nama atau nomor HP, atau filter (posisi, jenis kerja, hasil terakhir, sumber, tag,
tanggal) → buka kandidat → **Tambahkan ke lowongan** → pilih lowongan Draf/Buka yang belum
punya lamaran orang ini → sumber otomatis "Arsip" → simpan. Lamaran baru mulai dari Baru.

### E. Satu orang melamar dua lowongan

Satu kandidat, dua lamaran, masing-masing punya tahap, CV, dan catatan sendiri. Di lembar detail
tampil "Juga melamar: Waiter — Wawancara". Kalau satu lamaran Diterima, lamaran lain diberi
peringatan, tidak berubah sendiri.

### F. Kuota terisi dan lowongan ditutup

Daftar menampilkan "Diterima 2 dari 3" bila satu lowongan dipilih. Saat terisi penuh, muncul
pita **Kuota terpenuhi** dengan tombol **Tutup lowongan** (alur tutup Fase 1, ditambah centang
P8). Menandai Diterima saat kuota sudah penuh memunculkan peringatan dan butuh "Tetap terima"
(P6). Lamaran di lowongan Tutup tetap tampil di daftar untuk
menyelesaikan lamaran lama.

### G. Retensi dan hapus

- Tiap kandidat menyimpan `hapus_setelah`, dihitung ulang setiap lamarannya selesai (P5).
- `hris:harian` menghapus kandidat yang lewat tanggal dan tidak punya lamaran berjalan: berkas CV,
  lamaran, riwayat, lalu kandidat. Cek dulu bahwa cron `schedule:run` di cPanel benar-benar jalan
  sebelum fitur ini diiklankan ke HR.
- Hapus manual (P12) dari lembar kandidat.

### H. Kepala Divisi

Kartu Permintaan Tenaga miliknya mendapat label pemenuhan (P9). Tidak ada tautan ke daftar lamaran atau
Arsip, dan JSON-nya tidak memuat nama, tahap, atau biaya.

## 7. Mesin status Lamaran

```mermaid
stateDiagram-v2
    [*] --> BARU: HR catat lamaran
    BARU --> DISARING
    BARU --> INTERVIEW
    DISARING --> INTERVIEW
    INTERVIEW --> DITAWARI
    BARU --> DITERIMA: lompat maju (P2), peringatan bila lewat kuota
    DISARING --> DITERIMA
    INTERVIEW --> DITERIMA
    DITAWARI --> DITERIMA
    BARU --> DITOLAK: alasan wajib
    DISARING --> DITOLAK
    INTERVIEW --> DITOLAK
    DITAWARI --> DITOLAK
    BARU --> MUNDUR
    DISARING --> MUNDUR
    INTERVIEW --> MUNDUR
    DITAWARI --> MUNDUR
    DITERIMA --> DITAWARI: Batalkan keputusan (alasan)
    DITOLAK --> BARU: Batalkan keputusan, kembali ke tahap sebelumnya
    MUNDUR --> BARU: Batalkan keputusan, kembali ke tahap sebelumnya
```

Aturan kode:

- Kode tahap dipertahankan dari B5 (`BARU, DISARING, INTERVIEW, DITAWARI, DITERIMA, DITOLAK`),
  ditambah `MUNDUR`. Label UI: Baru, Disaring, Wawancara, Ditawari, Diterima, Ditolak, Mundur.
- Maju boleh ke tahap aktif mana saja yang lebih tinggi. Mundur tidak boleh, kecuali aksi
  **Batalkan keputusan** yang mengembalikan lamaran terminal ke tahap tepat sebelum keputusan
  (dibaca dari riwayat), dengan alasan wajib.
- `DITERIMA` mengunci baris lowongan (`lockForUpdate`) dan menghitung lamaran Diterima. Bila
  sudah sama dengan `jumlah`, API menjawab `409 kuota_penuh` kecuali permintaan membawa
  `lewat_kuota: true`; yang lewat kuota dicatat di audit.
- Setiap perpindahan menulis satu baris `hris_lamaran_riwayat` dan audit.
- Lamaran baru hanya untuk lowongan `DRAF` atau `BUKA` (P7).

Kaitan Fase 3: kolom `konversi` (`BELUM/BERHASIL/GAGAL`) dan `user_id`/`dw_pekerja_id` ditambah
di Fase 3, bukan sekarang.

## 8. Model data (koneksi `core`, satu migrasi baru dengan `down()` sungguhan)

**`hris_kandidat`**: `id` ULID · `nama` 120 · `hp` text terenkripsi · `hp_hash` char(64) (index, tidak unik, P10)
· `email` text terenkripsi nullable · `domisili` 120 nullable · `catatan` 1000 · `tag` json
(daftar kode dari setelan) · `sumber_awal` 16 · `terakhir_aktif_at` bigint ms · `hapus_setelah`
date nullable · kolom standar CoreRecord. Index: `hapus_setelah`, `terakhir_aktif_at`, `nama`.

**`hris_lamaran`**: `id` ULID · `kandidat_id` FK restrict · `lowongan_id` FK restrict · `tahap` 16
· `sumber` 16 · `catatan` 1000 · `alasan_tolak` 32 nullable · `alasan_catatan` 500 · `cv_path`,
`cv_nama`, `teks_cv` (untuk Fase 5) nullable · `diputus_at` bigint nullable · kolom standar.
**Unik** (`kandidat_id`, `lowongan_id`). Index (`lowongan_id`, `tahap`), (`kandidat_id`).

**`hris_lamaran_riwayat`**: `id` · `lamaran_id` FK cascade · `dari` · `ke` · `alasan` · `catatan`
· `oleh` · `waktu` bigint. Index (`lamaran_id`, `waktu`).

**Setelan baru** (`HrisSettingsService`, ubah hanya Admin Modul): `rekrutmenRetensiBulan` (12),
`rekrutmenAlasanTolak` (daftar P4),
`rekrutmenTag` (mis. Berpengalaman, Bisa shift malam, Panggil lagi).

Nomor HP:
- Satu fungsi `NomorHp::normal()` di API. Nomor Indonesia → `+62…`; nomor luar dalam format E.164
  diterima; selain itu `422` dengan pesan contoh format.
- CV yang disalin ke lamaran baru (P11) adalah salinan berkas, bukan rujukan, supaya menghapus
  satu lamaran tidak merusak lamaran lain.
- `hp_hash = HMAC-SHA256(nomor_normal, kunci)`. Kunci dari `HRIS_HP_KUNCI` di `.env` kalau ada,
  kalau tidak diturunkan dari `APP_KEY` dengan label `hris-hp`. Pencarian nomor hanya persis.
- Nomor, hash, isi CV tidak pernah masuk log atau audit.

Lama:
- `hris_pelamar` dan `hris_screening` tidak disentuh migrasi ini.
- Rute `/hris/pelamar*` dihapus dari `routes/v1.php` bersamaan dengan rilis layar baru.
- `ScreeningJob` dan `tapis()` dilepas.
- `hapusKedaluwarsa()` diganti versi kandidat.
- Tes B5 untuk pelamar dihapus, diganti tes Fase 2.
- Sebelum migrasi di produksi: cek baca-saja bahwa `hris_pelamar` masih 0 baris. Kalau tidak, berhenti dan tanya.

## 9. API (`/api/v1/hris`, HR/superadmin kecuali disebut)

| Metode | Path | Isi |
|---|---|---|
| GET | `/lowongan` | Fase 1, ditambah `hitung` per tahap dan `diterima` |
| GET | `/lamaran` | Daftar arah A (tanpa kontak): filter `lowongan` (kosong = semua yang Draf/Buka, plus Tutup bila diminta), `tahap`, `halaman`. `meta.ringkasan`: jumlah per tahap untuk pil dan kartu tindakan, `diterima`/`jumlah` bila satu lowongan |
| GET | `/kandidat/cari?q=` | Saran untuk langkah A2: cocok nama (awal kata, maks 8) atau nomor persis. Nomor tersamar, lamaran terakhir + hasil |
| POST | `/lowongan/{id}/lamaran` | Orang lama: `{kandidat_id, sumber, catatan?, cv?, pakai_cv_lama?}`. Orang baru: `{nama, hp, sumber, domisili?, email?, catatan?, cv?, cv_nama?, tetap_baru?}`; bila nomor sudah dipakai kandidat lain dan `tetap_baru` tidak dikirim → `409 hp_sudah_ada` (+ringkasan kandidat itu). `409 lamaran_sudah_ada` (+id), `409 lowongan_tutup` |
| GET | `/lamaran/{id}` | Detail + kandidat + lamaran lain + riwayat |
| POST | `/lamaran/{id}/tahap` | `{tahap, alasan?, catatan?, lewat_kuota?, berubah}` |
| POST | `/lamaran/{id}/batalkan` | `{alasan, berubah}` |
| PATCH | `/lamaran/{id}` | Catatan, ganti/hapus CV `{berubah}` |
| GET | `/lamaran/{id}/cv` | Unduh CV (HR saja, header `no-store`) |
| GET | `/kandidat` | Arsip: `q` (nama atau nomor persis), `posisi`, `jenis_kerja`, `hasil`, `sumber`, `tag`, `dari`, `sampai`, `halaman` |
| GET | `/kandidat/{id}` | Detail + semua lamaran |
| PATCH | `/kandidat/{id}` | Nama, HP, email, domisili, tag, catatan `{berubah}` |
| DELETE | `/kandidat/{id}` | `{alasan, berubah}`; ditolak bila ada lamaran Diterima yang sudah dikonversi (Fase 3) |
| POST | `/lowongan/{id}/tutup` | Fase 1, ditambah `tolak_sisa: bool` |
| GET | `/permintaan` | Fase 1, ditambah `pemenuhan {label, terisi, jumlah}` untuk semua peran |

Dokumen: `docs/api/hris.md`, `docs/db/hris.md`, `openapi.json`, `CONTEXT.md` (istilah Mundur,
Alasan tolak), `docs/modules/hris.md` (amandemen R2/R4).

## 10. Layar (laksamana-hris)

1. **Hub Rekrutmen**: tab Kebutuhan · Lowongan · **Lamaran** (ganti Pelamar) · **Arsip**.
2. **Daftar Lamaran** (`/kelola/rekrutmen/lamaran?lowongan=…&tahap=…`): chip lowongan, kartu
   tindakan, pil tahap, tabel/kartu dengan satu tombol tindakan, pita kuota bila satu lowongan
   dipilih, tombol **Tambah lamaran**. Gambar arah: `docs/mockup/rekrutmen-fase-2/gambar-arah/01`
   (desktop, usulan) dan `03` (HP). Arah `02` (dua panel) dipakai untuk detail di desktop.
3. **Detail lamaran**: halaman sendiri di HP (`05`), panel kanan di desktop. Bagian:
   kepala (nama, lencana tahap, tombol WA), aksi tahap, Lamaran ini (sumber, tanggal, CV,
   catatan), Kandidat (kontak, domisili, tag), Lamaran lain, Riwayat.
4. **Tambah lamaran**: kotak cari nama → pilih dari Arsip atau "+ Orang baru" → isian (`04`).
5. **Arsip Kandidat**: kotak cari, chip filter yang bisa dilipat, kartu kandidat dengan hasil
   terakhir, aksi Tambahkan ke lowongan.
6. **Pengaturan → Rekrutmen**: tambah retensi, alasan tolak, tag (sebelahan dengan penyetuju).
7. **Permintaan Tenaga** (Kepala Divisi): label pemenuhan.

Komponen yang dipakai ulang: `TabHub`, `LembarBawah`, `KotakKeputusan`, `rekrutmen-status.tsx`
(tambah tahap lamaran), `PilihPengguna` tidak perlu. Warna lencana tahap mengikuti DESIGN.md.
Cek 390px dan 1366px di browser, termasuk kosong, gagal, dan 409. HRIS belum punya mode gelap.

## 11. Bagian rancangan Sol yang sengaja disederhanakan

- Status lowongan **JEDA** tidak dibuat. Draf/Buka/Tutup dari Fase 1 cukup.
- Tidak ada alur "permintaan hapus" bertahap; cukup hapus dengan alasan dan konfirmasi (P12).
- Tag disimpan sebagai json di kandidat, tidak dibuat tabel sendiri. Jumlah kandidat kecil.
- Kanban diganti daftar seperti layar Kebutuhan (owner menolak kanban).
- Kunci hash HP boleh diturunkan dari `APP_KEY`, supaya tidak menambah rahasia baru di cPanel.
  Kalau `APP_KEY` diganti, kontak terenkripsi juga ikut rusak, jadi tidak ada kerugian tambahan.
- Catatan tidak dienkripsi terpisah; kontak (HP, email) yang dienkripsi.

## 12. Tahap kerja

Penulisan kode oleh Codex gpt-6-luna (kode saja). Claude memeriksa, menjalankan tes, uji browser,
dan rilis.

1. **API: data dan lamaran.** Migrasi, model, `NomorHp`, setelan, `kandidat/cari`, buat lamaran
   (salin CV lama), daftar lamaran, detail, Arsip, ubah kandidat. Tes: normalisasi, nomor dipakai
   bersama, nama sama, dua lowongan, lowongan Draf/Tutup, tanpa CV, Kepala Divisi dan penyetuju 403.
2. **API: tahap, kuota, retensi.** Tahap + lompat maju, tolak/mundur, batalkan keputusan, kuota
   dengan lock dan `lewat_kuota`, tutup + tolak sisa, pemenuhan untuk Kepala Divisi, retensi di `hris:harian`, hapus
   kandidat, unduh CV, cabut rute `/pelamar*` dan screening. Tes: 409 dua HR, kuota, retensi
   dengan lamaran berjalan, JSON Kepala Divisi tanpa nama/biaya.
3. **Layar HR.** `pnpm gen:api`, daftar lamaran (arah A), detail, tambah lamaran, Arsip, Pengaturan. Data
   palsu di stack uji lokal (`seed-rekrutmen.php` diperluas).
4. **Kepala Divisi dan rilis.** Label pemenuhan, dokumen arsitektur, cek `hris_pelamar` kosong
   (baca saja), deploy API dev → produksi + `artisan migrate` lewat SSH, merge web.

## 13. Di luar Fase 2

Template pesan WA dan jadwal wawancara, lembar nilai, penawaran, konversi ke karyawan/DW
(Fase 3) · website pelamar dan formulir Pekerja Harian (Fase 4) · AI baca CV (Fase 5) · impor
pelamar lama · gabung dua kandidat.

## 14. Berhenti dan tanya bila

- `hris_pelamar` di dev atau produksi ternyata berisi data.
- Cron `schedule:run` di cPanel tidak terbukti jalan (retensi otomatis jadi tidak bisa dijanjikan).
- Ada kebutuhan menampilkan kandidat ke selain HR.
