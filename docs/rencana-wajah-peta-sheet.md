# Rencana: wajah tahan perubahan, peta lokasi, bottom sheet (W1–W8, P1–P5, S1–S3)

Hasil sesi planning 2026-10-17 dengan owner. Lanjutan dari
[rencana-absensi-lokasi.md](rencana-absensi-lokasi.md) dan
[rencana-unduh-data.md](rencana-unduh-data.md). Prompt handoff:
`PROMPT-wajah-peta-sheet.md` di root workspace (di luar repo).

## 1. Latar

- Owner mendaftar wajah dengan poni, lalu dengan rambut disisir cek wajah menolak:
  wajah **terdeteksi** (YuNet), tetapi skor **pengenalan** (SFace) di atas ambang.
- Data dev (u-dwipa): jarak cosine 0,18 dan 0,16 (cocok), 0,75 (tidak cocok, terhadap
  pendaftaran sebelumnya). `faces/me/cek` tidak menyimpan skor, jadi kasus rambut
  disisir tidak tercatat.
- Ambang sekarang 0,4 (jarak). Acuan OpenCV untuk SFace: kemiripan ≥ 0,363 → jarak ≤ 0,637.
- Pendaftaran menyimpan **satu** descriptor; perubahan rambut langsung menjatuhkan skor.
- Talenta menampilkan peta layar penuh di Clock In langkah 1 sebelum foto.

## 2. Keputusan — wajah

| # | Keputusan |
|---|---|
| W1 | Masalahnya pengenalan (SFace), bukan deteksi |
| W2 | Daftar **3 foto** dengan pose dipandu: lurus → sedikit menoleh kiri → sedikit menoleh kanan. Arah tolehan diperiksa dari 5 landmark YuNet (posisi hidung relatif terhadap kedua mata); salah arah → diminta ulang. Server menyimpan beberapa descriptor di kolom `descriptor` yang ada (JSON array of arrays; array datar lama dibaca sebagai satu descriptor, tanpa migrasi). Skor = **jarak terkecil**. Cek duplikat dengan orang lain berlaku untuk setiap descriptor. Foto audit pendaftaran yang disimpan hanya foto lurus |
| W3 | "Lengkapi wajah": yang terdaftar dengan < 3 descriptor melihat kartu di Beranda dan menambah sendiri sampai 3 total. Foto baru diterima hanya bila **cocok dengan descriptor tersimpan** (jarak terkecil ≤ ambang) dan tidak cocok dengan orang lain. Mengganti wajah tetap lewat reset HR (A3) |
| W4 | Ambang bawaan `wajahAmbang` = **0,637** (cosine), bisa diubah HR di Kelola → Pengaturan |
| W5 | Setiap `POST /hris/faces/me/cek` dicatat sebagai audit `wajah_dicek` `{skor, cocok, model}` tanpa foto. HR melihat 10 skor terakhir per orang di Kelola → Wajah, dengan tanda bila ≥ 3 gagal dalam 7 hari ("perlu lengkapi atau reset wajah"). Kru tidak melihat skor |
| W6 | `/dev/kalibrasi` menampilkan persentil skor `wajah_dicek` (p50/p90/p95/p99, per model) di samping hasil uji beda-orang di perangkat, dan "ambang usulan" = titik tengah antara p99 orang-sama (audit) dan p1 beda-orang (sesi kalibrasi) bila keduanya ada. Kalibrasi 5–10 kru sebelum produksi |
| W7 | Template ikut belajar dari absen VALID: **ditunda** sampai ambang terkalibrasi |
| W8 | Risiko diterima: 0,637 lebih longgar → peluang wajah orang lain lolos saat absen naik, dan peluang `wajah_milik_orang_lain` palsu saat daftar naik. Ditutup oleh W6 |

## 3. Keputusan — peta

| # | Keputusan |
|---|---|
| P1 | Leaflet 1.9.x + tile OpenStreetMap standar, atribusi "© OpenStreetMap contributors" selalu tampil. CSP `img-src` tambah `https://tile.openstreetmap.org`. `Referrer-Policy: strict-origin-when-cross-origin` sudah mengirim referer origin (syarat kebijakan tile OSM). Tile tidak di-prefetch dan tidak di-cache oleh SW |
| P2 | Clock In langkah 1: peta layar penuh — titik "saya" + lingkaran akurasi, lingkaran radius setiap lokasi aktif (lokasi 0,0 dilewati), auto-fit ke saya + lokasi terdekat, bisa digeser/zoom. Header: kembali, judul + "Langkah 1 dari 2", tombol perbarui lokasi. Kartu bawah (S2): shift, nama lokasi terdekat, jarak, status di dalam/di luar area + akurasi, tombol **Lanjutkan** ke foto |
| P3 | Peta gagal dimuat (tile/JS gagal, offline) tidak menahan absen: kartu + Lanjutkan tetap jalan, area peta menulis "Peta tidak bisa dimuat" |
| P4 | Kelola → Lokasi: ketuk peta untuk menaruh titik dan geser penanda; slider radius 30–2000 m dengan lingkaran langsung; "Pakai posisi saya sekarang"; tempel tautan Google Maps (`@lat,lng`, `q=lat,lng`, `ll=`) atau koordinat `lat, lng`. Tanpa pencarian alamat |
| P5 | Kelola → Antrean: peta kecil di detail absen `LUAR_AREA` — titik absen, lingkaran akurasi, radius lokasi terdekat |

## 4. Keputusan — bottom sheet

| # | Keputusan |
|---|---|
| S1 | Komponen sendiri `LembarBawah` di atas `Modal`/`Dialog` `react-aria-components` (fokus terkunci, Esc, pembaca layar), usap-turun-untuk-tutup dengan pointer events, animasi CSS (hormati `prefers-reduced-motion`). Tanpa `vaul`. Lebar ≥ 768 px → dialog di tengah |
| S2 | Kartu Clock In: tidak bisa ditutup; dua tinggi — ringkas (default) dan penuh (daftar semua lokasi + jarak), diusap naik/turun atau diketuk pegangannya |
| S3 | Dipakai di: kartu Clock In, konfirmasi pulang awal, "Ajukan ke atasan", aksi baris Kelola di HP (putuskan antrean, edit lokasi). Form Pengajuan: ronde berikutnya |

## 5. Kompatibilitas & rilis

- Agen merge api (deploy otomatis ke dev) lalu hris (deploy otomatis PWA).
- PWA wajib jalan terhadap API lama: kirim `descriptor` (foto lurus) **dan** `descriptors`
  saat daftar; endpoint lengkapi / log cek 404 → sembunyikan kartu / panel.
- API wajib menerima klien lama: `descriptor` tunggal tetap sah.
