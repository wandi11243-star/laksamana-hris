# Rencana: absensi, lokasi, wajah, clock in/out (A10–A26)

Hasil sesi planning 2026-10-17 dengan owner. Rujukan Talenta:
[talenta-sistem-lokasi.md](talenta-sistem-lokasi.md). Keputusan lama A1–A9 ada di
`laksamana-api/docs/modules/hris.md` dan **tetap berlaku** (wajah di HP dengan
YuNet + SFace, tanpa liveness, tanpa geofence latar, login nama + PIN).

Issue server: `dwipapap/laksamana-api#292`. Prompt handoff untuk agen
pengerja: `PROMPT-absensi-lokasi.md` di root workspace (di luar repo).

## 1. Aturan yang dimaui owner (kata-kata owner)

> Walau jam masuknya jam 10, kita bisa masuk jam 9 atau jam 8, dan itu langsung
> approved kalau map sudah sesuai + muka valid. Pulangnya dihitung 9 jam (kerja
> 9 jam). Kalau sudah 9 jam, pulangnya langsung valid. Perlu approval kalau
> lokasi tidak benar / muka tidak pas. Kalau muka tidak pas, jangan langsung
> dikirim, kasih warning dulu.

## 2. Keputusan

| # | Topik | Keputusan |
|---|---|---|
| A10 | Platform | Tetap PWA. Deteksi mock location, emulator, root, dan absen latar **tidak mungkin**; risiko diterima. Pertahanan: wajah, foto audit, tanda curiga di server (A16) |
| A11 | Bentuk area | Tetap lingkaran (titik + radius 30–2000 m). Tanpa poligon |
| A12 | Lingkup lokasi | Satu daftar global, berlaku untuk semua orang. Tanpa lokasi per divisi/orang, tanpa lokasi sementara |
| A13 | Akurasi GPS | HP: `watchPosition` sampai ±15 detik, pakai fix dengan akurasi terbaik (berhenti lebih awal bila ≤ 20 m). Server: `dalam_area` hanya bila `jarak ≤ radius` **dan** `1 ≤ akurasi ≤ akurasiMaks` (setting baru, default 100 m). Akurasi 0/kosong/terlalu besar → `LUAR_AREA`. Tanpa toleransi `jarak − akurasi` |
| A14 | Fix yang dikirim | Fix dari langkah 1 bila umurnya ≤ 60 detik. Lebih tua → ambil ulang dan tampilkan lagi jarak + status sebelum kirim. Yang dilihat kru = yang dikirim |
| A15 | Lokasi 0,0 | HP melewati lokasi placeholder 0,0 seperti server |
| A16 | Anti-fraud | Server menghitung `curiga[]` per absen, **hanya tanda** (tidak memicu antrean), tampil di Kelola (Antrean, Rekap): `KOORDINAT_SAMA` (lat/lng persis sama dengan absen sebelumnya orang itu), `TITIK_PUSAT` (persis di koordinat pusat lokasi), `AKURASI_JANGGAL` (akurasi bulat kelipatan 100 atau ≤ 1 m), `KOORDINAT_KEMBAR` (orang lain mengirim koordinat identik ±5 menit) |
| A17 | Di luar lingkup | Absen offline (tetap hanya online), istirahat mulai/selesai, multi-shift per hari (satu pasang MASUK/PULANG; shift panjang ditulis satu shift di Jadwal), live tracking |
| A18 | Belum daftar wajah | Layar absen dikunci → diarahkan ke Daftar Wajah. Server: yang belum terdaftar **selalu** `WAJAH_KOSONG` (antrean). Setting `wajahWajib` dihapus (PUT lama yang masih mengirimnya diterima lalu diabaikan) |
| A19 | Cek wajah sebelum kirim | Endpoint baru `POST /hris/faces/me/cek {descriptor, model}` → `{terdaftar, cocok}`; tanpa skor, tidak menyimpan apa pun, rate limit per user. Tidak cocok → peringatan, foto ulang. Setelah **2** kali gagal muncul "Ajukan ke atasan": catatan wajib, absen masuk antrean `WAJAH`. Server tetap mencocokkan wajah saat `POST /hris/punches` (aplikasi bisa dilewati) |
| A20 | Clock in awal | VALID sampai `awalMenit` sebelum shift mulai (default diubah 60 → **180**). Lebih awal → `LUAR_SHIFT` |
| A21 | Clock in telat | **Selalu VALID**, ditandai `telat_menit` (dibanding `mulai + toleransiTelat`). Hanya clock in setelah jam selesai shift yang `LUAR_SHIFT`. `akhirMenit` tidak lagi dipakai untuk MASUK |
| A22 | Durasi kerja | Diukur dari jam clock in sampai jam clock out (istirahat ikut terhitung). Target durasi, urutan: (1) sel Jadwal hari itu (`selesai − mulai`, lintas tengah malam +24 j) → (2) override per orang `durasiKerja.orang[userId]` → (3) shift bawaan (`BAWAAN`) → (4) `durasiKerja.default` = 540 menit. Diatur HR di Kelola → Pengaturan |
| A23 | Clock out | Patokan dari jam **MASUK aktual** (masuk 08:00 + 9 j → boleh pulang 17:00). Durasi ≥ target → VALID. Durasi < target → **VALID** dengan `pulang_awal = true` + `kurang_menit`, dan sebelum kirim layar memberi peringatan + konfirmasi ("Belum 9 jam, kurang 1 j 20 m, boleh pulang 17:00. Tetap Clock Out?"). Clock out berikutnya menimpa yang lama (perilaku PULANG yang sudah ada). `pulang_awal` mengurangi komponen Ketepatan, tidak memengaruhi uang makan |
| A24 | Clock out terlalu telat | Durasi > target + `pulangLewatMenit` (setting baru, default 180) → `LUAR_SHIFT`. PULANG tidak lagi dicek jendela `dalamRentangShift` |
| A25 | Clock out tanpa clock in | Tidak ada MASUK (bukan DITOLAK) ≤ 18 j sebelumnya → antrean, alasan baru `TANPA_MASUK` |
| A26 | Alur "di luar ketentuan" | HP menebak dari data `me/today` (area + akurasi, jam awal, tanpa MASUK, pulang terlalu telat, wajah gagal) dan mewajibkan catatan bila di luar ketentuan. Bila server tetap membalas `422` karena alasan kosong, layar meminta catatan lalu mengirim ulang **payload yang sama** (tanpa jepret ulang) |
| — | Beranda | Setelah clock in, tampil "Boleh pulang HH:MM" (dari `me/today`) |

### Urutan alasan antrean (baru)

`LUAR_AREA` → `WAJAH` (terdaftar, tidak cocok) → `TANPA_MASUK` → *(jadwal tidak
terbaca: dicatat, tidak diantre)* → `TANPA_SHIFT` → `HARI_LIBUR` → `LUAR_SHIFT` →
`WAJAH_KOSONG`.

Perbaikan yang ikut: sekarang `shift === false` (jadwal tidak terbaca) membuat
fungsi langsung `''` **sebelum** cek wajah, jadi wajah orang lain lolos VALID
saat Jadwal gagal dibaca. `WAJAH` dan `TANPA_MASUK` kini dicek sebelum
short-circuit itu.

## 3. Celah kode saat ini yang ditutup

1. `lib/absen.ts` `kirimAbsen` mengambil GPS kedua kali saat Kirim (A14).
2. Layar menulis catatan "opsional" padahal server `422` bila antrean tanpa alasan (A26).
3. `akurasi` hanya direkam, tidak ikut memutuskan (A13).
4. `lokasiTerdekat` di `Absen.tsx` tidak melewati lokasi 0,0 (A15).
5. `PunchRules::tentukanAlasan` meloloskan wajah tidak cocok saat jadwal tidak terbaca (§2).

## 4. Kompatibilitas & deploy

- Merge `laksamana-api` → otomatis deploy ke **dev**; produksi manual. Deploy tidak
  pernah menjalankan `migrate`. Kolom baru `hris_ketukan.info` (JSON) harus
  **opsional**: kode memeriksa `information_schema` sekali per request dan, bila
  kolom belum ada, tidak menyimpannya serta menghitung `telat_menit`/`pulang_awal`
  langsung saat membentuk respons (`curiga` = `[]`). Owner menerapkan migrasi di
  dev/prod sendiri (`docs/deploy.md` § New core migrations).
- Merge `laksamana-hris` → `deploy-web.yml` langsung men-deploy PWA (default ke
  `dev-api`). PWA **wajib** tetap jalan terhadap API lama: `faces/me/cek` 404 →
  lewati cek wajah; field baru `me/today` tidak ada → sembunyikan "boleh pulang"
  dan lewati peringatan pulang awal; tebakan aturan memakai nilai bawaan.
