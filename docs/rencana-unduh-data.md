# Rencana: unduh data aplikasi (model wajah + mesin ORT) — D1–D12

> **DEPRECATED (S8)** — alur kru tidak lagi memakai unduhan ini. Lihat
> [`rencana-wajah-server.md`](rencana-wajah-server.md). Isi di bawah hanya
> berlaku untuk `/dev/kalibrasi` dan sebagai cadangan.

> Catatan S8 (`docs/rencana-wajah-server.md`): alur kru tidak lagi memakai
> unduhan ini. D1 (layar wajib Siapkan), D2 (gate rute kru), dan D4 (isi
> layar unduh) digantikan: pengenal wajah dihitung layanan VPS, HP hanya
> mengunggah foto. Dokumen di bawah berlaku untuk `/dev/kalibrasi` dan
> sebagai cadangan bila owner kembali ke on-device; bersih-bersih
> (`lib/data`, `sw-data.js`, `/siapkan`, model di `public/`) di PR
> terpisah.

Hasil sesi planning 2026-10-17 dengan owner. Lanjutan dari
[rencana-absensi-lokasi.md](rencana-absensi-lokasi.md). Hanya `laksamana-hris`;
API tidak berubah.

## 1. Masalah sekarang

- Data yang dibutuhkan pengenal wajah ±24,4 MB (tanpa kompresi):
  `ort/ort-wasm-simd-threaded.wasm` 14,2 MB, `ort/ort-wasm-simd-threaded.mjs`
  24 KB, `models/face_recognition_sface_2021dec_int8.onnx` 9,9 MB,
  `models/face_detection_yunet_2026may.onnx` 0,23 MB.
- Semuanya ikut precache Workbox (`apps/web/vite.config.ts`): terunduh diam-diam di
  latar saat service worker terpasang, tanpa progres, tanpa tanda selesai.
- Kekurangan baru ketahuan saat kru menekan Kirim / daftar wajah
  (`muatModel()` di `lib/absen.ts`, `lib/daftar.ts`): "Model … gagal dimuat".
- Kunjungan pertama belum dikendalikan SW (`registerType: 'prompt'`), jadi membuka
  Absen langsung bisa mengunduh berkas yang sama dua kali.
- iPhone: aplikasi Layar Utama punya penyimpanan terpisah dari Safari; berkas yang
  terunduh di Safari tidak terbawa.

## 2. Keputusan

| # | Topik | Keputusan |
|---|---|---|
| D1 | Urutan pertama kali | login → pasang ke Layar Utama → **layar wajib "Siapkan aplikasi"** → daftar wajah. Pasang wajib di iPhone (unduh tidak dimulai di Safari biasa), di Android hanya disarankan (tombol `beforeinstallprompt`, bisa dilewati) |
| D2 | Gate | Semua layar kru (di bawah `TataLetakKru`) menunggu data siap; Absen dan Daftar Wajah memeriksa ulang sebelum dipakai dan mengarahkan ke layar unduh bila hilang. `/kelola/*` tidak di-gate |
| D3 | Mekanisme | `/models/*` dan `/ort/*` **keluar** dari precache Workbox. Aplikasi mengunduhnya sendiri (`fetch` + `ReadableStream`, progres per byte) ke Cache Storage `hris-data-r<rev>`. SW melayani `/models/*` dan `/ort/*` *cache-first* dari cache itu (lalu jaringan bila tidak ada) |
| D4 | Isi layar | Penjelasan singkat (pengenal wajah berjalan di HP), ukuran total, saran Wi-Fi, tombol **"Unduh sekarang"** (tidak otomatis), satu progress bar "12,3 dari 24,4 MB", daftar tahap: Mesin pengenal → Model deteksi wajah → Model pengenal wajah. Android: peringatan bila `navigator.connection` melaporkan seluler atau `saveData` |
| D5 | Kapan siap | Setiap berkas cocok **ukuran + SHA-256** dengan `/data-manifest.json` yang dibuat saat build. Tanpa uji muat ORT |
| D6 | Gagal | Ulang otomatis 3× per berkas (jeda bertambah). Berkas yang sudah lolos tidak diunduh lagi. Lalu "Coba lagi" dengan pesan sesuai penyebab: tidak ada koneksi, penyimpanan penuh (`QuotaExceededError`), berkas rusak (checksum). Aplikasi ditutup di tengah → lanjut dari berkas yang belum lolos. Tanpa HTTP Range |
| D7 | Penyimpanan | `navigator.storage.persist()` sebelum unduh; `navigator.storage.estimate()` → peringatan bila sisa < ±60 MB |
| D8 | Versi data baru | Rev naik (isi berkas berubah): data lama tetap dipakai, data baru diunduh dengan layar yang sama, diganti setelah lolos verifikasi, lalu cache lama dihapus. Cache rev yang lolos diberi penanda `/__lengkap`; SW dan cek cepat mengabaikan cache tanpa penanda, supaya unduhan setengah jalan tidak mencampur `.mjs`/`.wasm` ORT dua versi. Perubahan id model descriptor (daftar wajah ulang) di luar lingkup |
| D9 | Profil | Baris "Data aplikasi: Siap · 24,4 MB" + tombol "Periksa & unduh ulang". Tanpa tombol hapus |
| D10 | Kru lama | Workbox menghapus entri `/ort/*` + `/models/*` dari precache saat SW baru **aktif**, sebelum kode halaman baru jalan. Karena itu SW baru menyelamatkannya saat `install` ke cache `hris-data-migrasi`. Lalu halaman mencari berkas yang sama di cache itu (dan `workbox-precache-*`), salin ke `hris-data-r<rev>`, verifikasi SHA-256. Cocok → tidak diunduh; `hris-data-migrasi` dihapus setelahnya. Layar menampilkan "Memeriksa data…" |
| D11 | Cek rutin | Saat aplikasi dibuka dan sebelum absen: cek cepat (keempat berkas ada di cache + ukuran cocok manifes). SHA-256 penuh hanya setelah unduh, setelah salin (D10), dan saat "Periksa & unduh ulang" |
| D12 | Rilis | Agen membuka PR sampai CI hijau; **owner yang merge** di jam sepi (merge = deploy PWA) |

## 3. Catatan teknis

- nginx menyajikan `.wasm`/`.onnx`/`.mjs` dengan gzip: `Content-Length` (bila ada)
  adalah ukuran terkompresi, sedangkan byte dari stream sudah didekompresi. Total
  progres **selalu** dari ukuran di manifes, bukan dari header.
- `<rev>` = hash gabungan SHA-256 di manifes (bukan angka manual), sehingga
  `RUNTIME_CACHE_REV` di `vite.config.ts` tidak dibutuhkan lagi untuk berkas ini.
- `ort.env.wasm.wasmPaths = '/ort/'` dan URL model tetap; SW yang memastikan berkas
  itu diambil dari `hris-data-r<rev>`. Bila SW tidak aktif (peramban tanpa SW,
  kunjungan pertama), kode memuat model dari cache secara eksplisit
  (`caches.match` → `ArrayBuffer` → `InferenceSession.create(buffer)`).
