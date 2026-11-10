# Rekrutmen Fase 4: website lowongan untuk pelamar (bekal)

**Status:** belum dikerjakan, ditunda oleh owner. Ditulis 10 November 2026, setelah Fase 3 live.

Berkas ini **bukan rencana kerja**. Isinya konteks dan keputusan yang sudah ada, supaya sesi berikutnya
bisa langsung menyusun rencana. Rencana lengkapnya ditulis saat fase ini dimulai, dengan nama
`YYYY-MM-DD-rekrutmen-fase-4.md` dan pola yang sama dengan rencana Fase 1–3 di folder ini.

## Tujuan

Pelamar membuka website lowongan (repo baru), melihat daftar lowongan yang sudah terbit, mengisi formulir, mengunggah CV, dan menyetujui
pemrosesan datanya. Lamaran itu langsung masuk ke HRIS sebagai Lamaran dengan sumber `WEBSITE`, di
tahap Baru, dan HR melanjutkannya dengan alur Fase 2–3 yang sudah ada.

Fase ini selesai kalau:

- lowongan terbit tampil publik tanpa login, tanpa biaya dan tanpa data internal;
- lamaran dari website masuk ke Kandidat dan Lamaran yang benar, termasuk kandidat lama;
- persetujuan pelamar tercatat (teks versi berapa, kapan), dan tercatat pula persetujuan AI kalau
  Fase 5 sudah ada;
- spam dan unggahan berbahaya tertahan;
- HR bisa membedakan lamaran website dari lamaran yang dicatat sendiri.

## Arah baru dari owner (10 Nov 2026)

Website lowongan dibuat sebagai **repo baru dengan tech stack sendiri**, terpisah dari
`laksamana-homepage` dan `laksamana-hris`. Ini menggantikan rencana awal memakai `/careers` di
homepage. Stack dan repo diputuskan di "Keputusan diskusi 10 Nov 2026".

Tiga hal yang diminta:

1. **Halaman utama mirip career.dana.id.** Judul, tombol filter, kotak cari, dan "N lowongan
   tersedia". Kiri: filter centang (divisi, jenis kerja, lokasi). Kanan: satu kotak per divisi
   berisi nama dan deskripsi singkat divisi, bisa dibuka-tutup, dan di dalamnya daftar lowongan
   (posisi, lokasi, panah). Halaman detail lowongan: tombol kembali, header berwarna berisi posisi
   dan lokasi, lalu "Tentang divisi", "Tentang peran", "Yang akan dikerjakan", kualifikasi, dan
   tombol lamar. Rujukan tata letak saja: warna, logo, dan teks memakai identitas Laksamana Muda.
2. **Link khusus dari HR untuk pelamar tertentu.** Lihat "Keputusan diskusi 10 Nov 2026".
3. **Lamaran diterima HR di `hris.laksamanamuda.id`**, sebagai Lamaran biasa. Website tidak
   punya database sendiri; semua data lewat `laksamana-api`.

### Akibat untuk data yang belum ada

`hris_lowongan` sekarang hanya punya `posisi`, `divisi`, `jenis_kerja`, `jumlah`, `deskripsi`
(satu teks), `tutup_tgl`, dan `kriteria`. Untuk halaman seperti di atas masih kurang:

- deskripsi publik per divisi (teks "Tentang divisi");
- isi lowongan yang terstruktur: tentang peran, tanggung jawab, kualifikasi (atau satu teks
  berformat sederhana, seperti `$fmt` di surat penawaran);
- lokasi (kalau memang ada lebih dari satu tempat kerja; kalau tidak, filter lokasi dibuang);
- slug atau id publik untuk URL yang rapi;
- penanda lowongan tampil di website atau hanya lewat link.

Semua ini diisi HR dari HRIS, bukan dari website.

## Keputusan diskusi 10 Nov 2026

Disusun dari diskusi owner dengan dua penilai independen (GPT dan Gemini). Klaim tentang kode
sudah dicek ke sumbernya. Bagian ini **mengalahkan** usulan lain di berkas ini kalau berbeda.

### Repo dan stack

- Repo `laksamana-karir`, domain `career.laksamanamuda.id`, punya `DESIGN.md` sendiri.
- **Nuxt dengan SSR, di VPS.** Pratinjau WA (meta tag OG) harus ada di HTML awal, termasuk untuk
  lowongan yang baru terbit, tanpa build ulang. Astro boleh dipertimbangkan, tapi tetap butuh
  mode SSR. Mulai **tanpa cache HTML** supaya perubahan HR langsung terlihat.
- Website tanpa database. Semua aturan di `laksamana-api`.
- Satu lokasi kerja, jadi tidak ada filter lokasi.

### Terbit dan tampil

- **Tidak ada langkah "terbit ke website" terpisah.** Dialog **Terbitkan** yang sudah ada diberi
  pilihan: **Tampil di website karir** (bawaan) atau **Hanya lewat link**, plus tombol pratinjau.
- Setelah terbit, detail lowongan di HRIS menampilkan **Salin link** (dengan pilihan penanda
  sumber: WA, Instagram, dst.), status tampil yang bisa diganti kapan saja, dan **Lihat di website**.
- **HR boleh mengedit lowongan yang sudah terbit.** Saat ini `ubahLowongan` hanya mengizinkan
  Draf (`HrisRekrutmenService.php`); perlu dilonggarkan untuk isian publik, dan perubahannya masuk
  audit.
- Lowongan publik hanya yang terbit, berstatus Buka, dan belum lewat `tutup_tgl` (WIB). Filter
  tanggal dilakukan di query, karena cron cPanel belum pasti jalan.

### Link khusus (ketiganya dipakai, tapi bukan tiga sistem)

| Jenis | Bentuk | Aturan |
|---|---|---|
| Link lowongan | `/lowongan/{slug}?dari=wa` | Publik. Lowongan tutup tetap bisa dibuka, dengan keterangan "sudah ditutup" dan tanpa tombol lamar |
| Hanya lewat link | `/lowongan/{slug}-{kode acak}` | Pilihan tampil pada Lowongan. Tidak muncul di daftar, sitemap, atau indeks. Bisa diteruskan orang, jadi bukan rahasia |
| Undangan pribadi | `/undangan/{token}` | Tabel baru. Terikat **satu Kandidat dan satu Lowongan**. Token acak, disimpan sebagai hash; HR hanya melihat link utuh saat dibuat |

Aturan undangan:

- **Tanpa masa berlaku** (keputusan owner), tetapi: **sekali pakai**, **bisa dicabut HR**, dan
  undangan untuk melamar tidak berlaku lagi saat lowongan ditutup. Membuat ulang mencabut yang lama.
- Dua tujuan: **LAMAR** (Kandidat dari Arsip melamar lowongan ini) dan **LENGKAPI** (menunjuk
  Lamaran yang sudah ada; pelamar mengunggah CV dan memberi persetujuan). LENGKAPI menutup celah
  "CV yang diunggah HR tidak punya jejak persetujuan" di ADR-0013, syarat AI di Fase 5.
- Membuka link, pratinjau WA, atau kiriman yang gagal validasi **tidak** menghabiskan undangan.
  Undangan habis secara atomik setelah kiriman tersimpan.
- Halaman undangan hanya menampilkan nama dan HP **tersamar** dan terkunci. Server menentukan
  Kandidat dari token; data Kandidat lama tidak ditimpa. Perubahan kontak dari pelamar dicatat
  sebagai usulan untuk HR.
- Kiriman undangan langsung menjadi Lamaran tahap Baru (tanpa antrean verifikasi terpisah). Tahap
  Baru sudah menjadi tempat HR memeriksa.
- Halaman bertoken: `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, tanpa
  analytics, OG generik tanpa identitas.
- HRIS menampilkan daftar undangan per Kandidat/Lamaran: tujuan, pembuat, status (menunggu,
  terpakai, dicabut), tombol cabut, buat ulang, dan kirim lewat WA.

### Sumber lamaran

- Semua lamaran dari website: `sumber = WEBSITE`. Enum `sumber` tidak diubah.
- Kolom baru di `hris_lamaran`: asal kunjungan (`wa`, `ig`, ...), `undangan_id`. Penanda `?dari=`
  hanya atribusi dan bisa dipalsukan.
- Melengkapi Lamaran lama lewat LENGKAPI tidak mengubah `sumber` aslinya.

### Formulir

- Satu halaman, untuk HP: label selalu terlihat, keyboard angka untuk HP, target sentuh minimal
  44px, galat di dekat isian, data tidak hilang kalau kiriman gagal.
- **Wajib:** nama, nomor WhatsApp, domisili (kecamatan/kota), persetujuan.
- **Opsional:** email.
- **Karyawan:** pengalaman singkat (boleh "Belum berpengalaman"), kesiapan mulai kerja.
- **Pekerja Harian:** pengalaman singkat, ketersediaan hari/jam. Beri tahu bahwa diterima berarti
  masuk pool, bukan jaminan mendapat shift.
- Jangan meminta KTP, alamat lengkap, agama, atau foto diri.
- **CV: opsional untuk semua jenis kerja, hanya PDF, maksimal 5 MB.** Pesan galat ukuran harus
  membantu ("simpan ulang dari Canva dengan ukuran lebih kecil"). Pelamar tanpa PDF tetap bisa
  melamar lewat isian pengalaman.
- **Boleh melamar beberapa lowongan** (sudah didukung: unik per Kandidat + Lowongan).
- Konfirmasi: layar dengan nomor bukti, posisi, waktu, dan langkah berikutnya. Tanpa WA atau email
  otomatis, tanpa janji waktu balasan.

### Persetujuan

- Tanpa centang bawaan. Pisahkan persetujuan proses rekrutmen dari persetujuan simpan untuk
  kesempatan berikutnya dan persetujuan AI, mengikuti hasil cek pengacara.
- Simpan versi teks, salinan teks, pilihan, waktu server, konteks Lamaran, dan hash berkas CV.
  Server menolak versi yang bukan versi aktif. CV baru tidak mewarisi persetujuan berkas lama.

### Pelamar ganda

- Publik **tidak pernah** diberi tahu bahwa nomor sudah ada, dan tidak pernah menerima nama
  Kandidat lain. Rute HR sekarang melempar `hp_sudah_ada` berisi nama; rute publik tidak boleh
  memakai jalur itu.
- Lamaran biasa membuat Kandidat baru dan memberi tanda peringatan nomor sama untuk HR. HR yang
  menggabungkan.
- Kunci idempotensi per kiriman: tekan kirim dua kali karena sinyal lemah tidak membuat dua Lamaran.

### Syarat kerja di lowongan

| Isian | Bentuk | Tampil |
|---|---|---|
| Waktu kerja | Pilih satu atau lebih: Pagi, Sore, Malam, Bergantian | Label di header ("Shift malam") dan bisa jadi filter |
| Usia minimal | Angka, boleh kosong | "Min. 18 tahun" |
| Syarat lain | Bagian dari teks kualifikasi | Butir di bagian Kualifikasi |

Gaji tetap tidak tampil (K6).

### Data dan API

- `hris_divisi`: ringkasan dan deskripsi publik ("Tentang divisi").
- `hris_lowongan`: slug stabil, kode acak untuk "hanya lewat link", pilihan tampil, tentang peran,
  yang akan dikerjakan, kualifikasi publik (terpisah dari `kriteria` internal), waktu kerja, usia
  minimal.
- `hris_lamaran`: asal kunjungan, `undangan_id`, snapshot jawaban formulir, kunci idempotensi,
  tanda nomor sama.
- Tabel baru: undangan, persetujuan.
- Bentuk respons publik sendiri (misalnya `bentukLowonganPublik()`). **Jangan** memakai
  `bentukLowongan()`, karena memuat biaya, jumlah, dan hitungan pelamar.
- Rute publik di bawah `/api/v1/karir`, misalnya:

| Metode | Path | Tujuan |
|---|---|---|
| GET | `/karir/lowongan` | Daftar per divisi, filter, cari, jumlah |
| GET | `/karir/lowongan/{slug}` | Detail, termasuk "hanya lewat link" |
| GET | `/karir/persetujuan` | Teks dan versi aktif |
| POST | `/karir/lamaran` | Kiriman biasa (multipart) |
| GET | `/karir/undangan/{token}` | Info undangan, identitas tersamar |
| POST | `/karir/undangan/{token}` | Kiriman lewat undangan (multipart) |

  Membuat dan mencabut undangan lewat rute HR yang terautentikasi.
- Keamanan: Turnstile diverifikasi di server (termasuk hostname), batas kiriman per IP yang
  toleran IP bersama, multipart (bukan base64), cek jenis berkas dari isinya (`CvBerkas` sekarang
  mengecek ekstensi), batas ukuran, penyimpanan privat. Kalau ekstraksi teks PDF gagal atau
  terlalu lama, lamaran tetap tersimpan.
- CORS untuk `career.laksamanamuda.id` hanya pada rute `/karir`.

### Tampilan

- Rujukan tata letak: career.dana.id (lihat "Arah baru"). Identitas Laksamana Muda.
- Hasil pencarian membuka kotak divisi yang cocok. Ada keadaan kosong dan tombol reset filter.
  Di HP, filter menjadi panel geser.

## Keputusan yang sudah ada

| Sumber | Isi |
|---|---|
| ADR-0013 (`laksamana-api/docs/adr/0013-...`) | Kandidat dan Lamaran terpisah. Lowongan publik hanya yang sudah **terbit** dari Permintaan Tenaga. |
| ADR-0013, Konsekuensi | Teks persetujuan, lama penyimpanan, dan transfer data lintas negara **harus dicek pengacara** sebelum website live. |
| ADR-0013, Amandemen 2026-11-09 | Nomor HP boleh sama antar Kandidat (nomor keluarga). Kecocokan hanya jadi peringatan untuk HR, tidak menggabungkan otomatis. |
| Rencana Fase 1, K6 | **Biaya tidak pernah tampil** di lowongan publik. |
| `temuan-fitur-hris.md` F28 | Owner: "butuh tapi masih agak lama". Halaman publik masih jelek dan akan dirombak total. |
| Aturan workspace | Data asli (CV, data kandidat) tidak boleh dikirim ke agen atau layanan lain selama pengembangan. Uji pakai CV contoh buatan. |

## Yang sudah tersedia di kode

- `HrisLamaranService::SUMBER` sudah memuat `WEBSITE`. `store()` sudah membuat Kandidat baru atau
  memakai Kandidat lama, menyimpan CV (`CvBerkas`), dan mengekstrak teks CV (`EkstraksiCv` ke
  `hris_lamaran.teks_cv`).
- Rute yang ada (`POST /hris/lowongan/{id}/lamaran`) hanya untuk HR yang sudah login. Website
  butuh rute publik tersendiri, jangan membuka rute HR.
- Retensi Arsip Kandidat diatur di Pengaturan, dihitung dari aktivitas terakhir, dan dijalankan
  tugas harian pukul 01.10 WIB.
- `laksamana-homepage` punya `/careers` yang masih placeholder (`src/router/index.ts`). Nanti cukup
  diarahkan ke website lowongan.
- Tabel lama `hris_pelamar` dan `hris_screening` (B5) tidak dipakai lagi. Jangan dihidupkan.

## Penghalang sebelum mulai

1. Rombakan homepage (F28) tidak lagi menghalangi, karena website lowongan berdiri sendiri.
2. **Cek pengacara** untuk teks persetujuan, retensi, dan transfer data lintas negara (ADR-0013).
3. Bagian API (rute publik, anti-spam, pencatatan persetujuan) **bisa dikerjakan lebih dulu**
   tanpa menunggu cek pengacara.

## Pertanyaan yang masih terbuka

1. Teks persetujuan, lama simpan, dan transfer data lintas negara: tunggu cek pengacara.
2. Siapa yang menangani permintaan tarik persetujuan dan hapus data dari pelamar?
3. Isi halaman kosong: kalau tidak ada lowongan, apa yang ditampilkan (misalnya ajakan mengikuti
   Instagram)?

## Risiko yang perlu dirancang

- **Spam dan bot:** butuh captcha (Cloudflare Turnstile cocok), batas permintaan per IP, dan batas
  ukuran berkas.
- **Unggahan berbahaya:** cek jenis berkas dari isinya, bukan dari nama. Simpan di luar folder
  publik, seperti `CvBerkas` sekarang.
- **Kandidat ganda:** pelamar lama melamar lagi dengan nomor yang sama. Ikuti amandemen
  2026-11-09: tandai untuk HR, jangan gabungkan otomatis.
- **Kebocoran data internal:** respons publik hanya berisi posisi, divisi dan deskripsinya, jenis
  kerja, isi lowongan, syarat kerja, dan tanggal tutup. Tanpa biaya, tanpa jumlah pelamar.
- **cPanel:** tidak ada queue worker. Semua proses lamaran harus selesai dalam satu request.
- **Ekstraksi PDF sinkron:** `EkstraksiCv::dariPdf` berjalan di request yang sama. PDF besar bisa
  kehabisan waktu atau memori di cPanel. Batas 5 MB, dan kegagalan ekstraksi tidak menggagalkan
  lamaran.
- **Nomor HP di DW unik** (`dw_pekerja.no_hp`), sedangkan Kandidat boleh berbagi nomor keluarga.
  Konversi Fase 3 menautkan ke baris DW yang nomornya sama; uji ulang untuk pelamar dari website.
- **Undangan diteruskan ke orang lain:** token bukan bukti identitas. Karena itu identitas
  ditampilkan tersamar dan data Kandidat tidak ditimpa.

## Langkah pertama untuk agen

1. Baca berkas ini, ADR-0013, rencana Fase 2 dan 3, `laksamana-api/CONTEXT.md` (Kandidat,
   Lamaran, Lowongan), dan `laksamana-homepage/PRODUCT.md` untuk identitas merek.
2. Tanyakan "Pertanyaan yang masih terbuka" ke owner. Jangan menebak keputusan yang belum ada.
3. Buat alur, flowchart, dan mockup (pola `docs/mockup/rekrutmen-fase-N.html`) sebelum ada kode.
4. Tulis rencana lengkap, lalu serahkan coding ke delegasi sesuai kebiasaan proyek.
