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
homepage. Stack dan nama repo belum dipilih.

Tiga hal yang diminta:

1. **Halaman utama mirip career.dana.id.** Judul, tombol filter, kotak cari, dan "N lowongan
   tersedia". Kiri: filter centang (divisi, jenis kerja, lokasi). Kanan: satu kotak per divisi
   berisi nama dan deskripsi singkat divisi, bisa dibuka-tutup, dan di dalamnya daftar lowongan
   (posisi, lokasi, panah). Halaman detail lowongan: tombol kembali, header berwarna berisi posisi
   dan lokasi, lalu "Tentang divisi", "Tentang peran", "Yang akan dikerjakan", kualifikasi, dan
   tombol lamar. Rujukan tata letak saja: warna, logo, dan teks memakai identitas Laksamana Muda.
2. **Link khusus dari HR untuk pelamar tertentu.** Bentuknya belum diputuskan. Lihat "Usulan link
   khusus" di bawah.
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

### Usulan link khusus (belum diputuskan)

| Jenis | Cara kerja | Kegunaan |
|---|---|---|
| Link lowongan | URL publik satu lowongan, plus penanda sumber (`?dari=wa`, `ig`) | HR membagikan di WA atau medsos; HR tahu lamaran datang dari mana |
| Lowongan tidak tercantum | Lowongan tidak tampil di daftar, hanya bisa dibuka lewat link | Posisi yang tidak ingin diumumkan, atau kebutuhan Pekerja Harian mendadak |
| Undangan pribadi | HR membuat link dari Kandidat atau Lamaran di HRIS. Link berisi token, sekali pakai, ada masa berlaku. Nama dan HP sudah terisi; pelamar tinggal unggah CV dan setuju | Kandidat dari Arsip diajak melamar lagi; pelamar yang datang langsung atau lewat WA mengirim CV sendiri **sekaligus mencatat persetujuannya** (ini juga syarat AI di Fase 5) |

Usulan awal: ketiganya dipakai, dengan undangan pribadi sebagai yang paling bernilai, karena
menutup celah "CV yang diunggah HR tidak punya jejak persetujuan" di ADR-0013.

### Hal teknis yang ikut berubah

- **Pratinjau link di WhatsApp** (judul, posisi, gambar) hanya muncul kalau HTML-nya sudah berisi
  meta tag saat dibuka. Halaman lowongan harus dirender di server atau dibangun statis, bukan SPA
  murni. Ini syarat saat memilih stack.
- **CORS dan domain:** domain website (misalnya `karir.laksamanamuda.id`) masuk ke daftar origin
  `laksamana-api` khusus untuk rute publik rekrutmen.
- **Hosting:** cPanel atau VPS, sesuai stack yang dipilih.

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

1. **Stack dan domain repo baru** belum dipilih. Rombakan homepage (F28) tidak lagi menghalangi,
   karena website lowongan berdiri sendiri.
2. **Cek pengacara** untuk teks persetujuan, retensi, dan transfer data lintas negara (ADR-0013).
3. Bagian API (rute publik, anti-spam, pencatatan persetujuan) **bisa dikerjakan lebih dulu**
   tanpa menunggu dua penghalang di atas.

## Pertanyaan untuk owner (tanyakan sebelum menyusun rencana)

1. Stack, nama repo, dan domain website lowongan apa? (Sudah diputuskan: repo baru.)
2. Isian wajib apa saja? Nama, HP, CV, domisili, email, atau ada pertanyaan per lowongan?
3. Apakah CV wajib, khususnya untuk Pekerja Harian? Bolehkah foto atau tangkapan layar dari HP?
4. Pelamar menerima konfirmasi lewat apa: hanya layar "terima kasih", atau ada pesan WA atau email?
5. Bolehkah satu orang melamar beberapa lowongan sekaligus?
6. Apakah HR perlu menyetujui sebuah lowongan untuk tampil di website, atau semua yang terbit
   otomatis tampil?
7. Apakah ada batas lamaran per lowongan, atau lowongan ditutup otomatis?

## Risiko yang perlu dirancang

- **Spam dan bot:** butuh captcha (Cloudflare Turnstile cocok), batas permintaan per IP, dan batas
  ukuran berkas.
- **Unggahan berbahaya:** cek jenis berkas dari isinya, bukan dari nama. Simpan di luar folder
  publik, seperti `CvBerkas` sekarang.
- **Kandidat ganda:** pelamar lama melamar lagi dengan nomor yang sama. Ikuti amandemen
  2026-11-09: tandai untuk HR, jangan gabungkan otomatis.
- **Kebocoran data internal:** respons publik hanya berisi posisi, divisi (kalau owner setuju),
  jenis kerja, kualifikasi, dan tanggal tutup. Tanpa biaya, tanpa jumlah pelamar.
- **cPanel:** tidak ada queue worker. Semua proses lamaran harus selesai dalam satu request.

## Langkah pertama untuk agen

1. Baca berkas ini, ADR-0013, rencana Fase 2 dan 3, `laksamana-api/CONTEXT.md` (Kandidat,
   Lamaran, Lowongan), dan `laksamana-homepage/PRODUCT.md` untuk identitas merek.
2. Ajukan pertanyaan di atas ke owner. Jangan menebak.
3. Buat alur, flowchart, dan mockup (pola `docs/mockup/rekrutmen-fase-N.html`) sebelum ada kode.
4. Tulis rencana lengkap, lalu serahkan coding ke delegasi sesuai kebiasaan proyek.
