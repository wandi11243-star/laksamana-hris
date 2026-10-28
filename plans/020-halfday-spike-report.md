# Spike 020: Half-day dan guard tumpang-tindih/libur (laporan investigasi)

Tanggal: 2026-10-28. Worktree baca: `/tmp/opencode/hris-017`, basis `f05b3c4`.
Tidak ada file produksi yang diubah untuk spike ini.

## Ringkasan eksekutif

Tiga klaim latar spike terverifikasi benar di worktree:

1. Form pengajuan hanya mengenal rentang hari penuh (`dari`/`sampai`), tanpa `durasi`/`sesi`.
2. Tidak ada cek tumpang-tindih dan tidak ada peringatan libur di kode web pengajuan.
3. Data kalender yang dibutuhkan guard sudah ada di repo (seed libur 2027 + opt-in cuti bersama).

STOP condition tidak terpicu: backend TIDAK memodelkan `durasi` untuk pengajuan
(bukti di bagian Bukti). Satu drift kecil: opt-in cuti bersama ada di file yang
disebut spike (`ImporLibur.tsx`) tapi nomor baris bergeser sedikit. Detail di bawah.

## Bukti (hasil evidence pass)

1. `apps/web/src/halaman/pengajuan/FormIzinCuti.tsx:26-27`
   State hanya `dari` dan `sampai`. Body POST di `:91-92` hanya
   `{ jenis, dari, sampai?, alasan, lampiran? }`. Grep `durasi|sesi` di file ini
   hanya kena `dari`/`sampai`, nol kena `durasi`/`sesi` sebagai konsep.
2. `packages/api/src/types.ts:350-357`
   `PengajuanBody { jenis, dari, sampai?, alasan, lampiran?, lampiran_nama? }`.
   Nol `durasi`/`sesi`. Record `Pengajuan` (`:329-347`) menyimpan `hari: number`
   hari penuh. Satu-satunya `durasi` di repo adalah cadangan absen
   (`durasiKerja`, `types.ts:217`) dan helper tampil (`DaftarPengajuan.tsx:57`),
   tidak terkait pengajuan cuti. Jadi backend belum memodelkan `durasi`.
3. `apps/web/src/lib/data/libur-2027.ts:12-31` dan `:33-42`
   `liburNasional2027` (18 tanggal, sumber SKB 3 Menteri) dan `cutiBersama2027`
   (8 tanggal) sudah di repo. Guard tidak perlu sumber data baru.
4. `apps/web/src/halaman/kelola/ImporLibur.tsx` sekitar baris 168-179
   (spike menulis 177-179, drift kecil): checkbox "Sertakan cuti bersama" plus
   catatan "Cuti bersama tidak wajib untuk swasta". Artinya kalender
   PERUSAHAAN bersifat opt-in per impor, guard harus baca dari API kalender
   (`/hris/calendar`), bukan dari seed statis.
5. `apps/web/src/halaman/pengajuan/FormUbahShift.tsx:133-143` + `:167-178`
   Preseden UX yang harus ditiru: langkah 1 menampilkan konteks
   ("Jadwal saat ini") tanpa memblokir, `lanjut()` (`:69-84`) memblokir pindah
   langkah lewat `setSalah` + return, dan langkah 3 (`Tinjau`) punya satu
   tombol kirim. Pola "peringatan = konteks non-blokir, pelanggaran =
   `setSalah` pemblokir" ini yang dipakai matriks di bawah.
6. Mesin hitung yang bisa dipakai ulang:
   `ringkas-hari.ts:1-11` (`hitungHariKerja`) sudah mengecualikan akhir pekan,
   roster libur, dan `NASIONAL`. `FormIzinCuti.tsx:67-70` sudah membangun
   `bukanHariKerja` dari `/hris/me/jadwal` + `/hris/calendar`. Guard libur
   tinggal membaca himpunan yang sama, bukan membangun ulang.
7. Model shift mendukung sesi berbasis jeda:
   `types.ts:771-774` (`BlokShift { mulai, selesai }`) dan
   `Shift.tsx:400` ("Jeda tidak dihitung sebagai durasi kerja", 1-3 blok
   berurutan, hanya blok terakhir boleh lewat tengah malam). Kru split-shift
   punya dua blok nyata, jadi sesi "sebelum/sesudah jeda" punya jangkar data.
8. Tidak ada cek tumpang-tindih di web: grep `tumpang|bentrok|overlap|duplikat`
   di `apps/web/src` hanya kena duplikat absen dan duplikat input kalender,
   nol di alur pengajuan. Error `sudah_menunggu` (`errors.ts:20`, "Masih ada
   pengajuan aktif...") adalah penolakan kasar satu-aktif, bukan deteksi
   rentang bertumpuk.

## Rekomendasi: semantik sesi

Rekomendasi: sesi = SEBELUM_JEDA / SESUDAH_JEDA, dijangkarkan ke blok shift
kru pada tanggal itu.

- Shift 2 blok: SEBELUM_JEDA = Blok 1, SESUDAH_JEDA = Blok 2. Ini kasus kru
  split-shift yang memotivasi spike, dan pemetaannya eksak.
- Shift 1 blok: fallback "tengah shift" (paruh pertama/kedua dari jam
  mulai-selesai). Aturan fallback ditulis eksplisit di kontrak agar absen dan
  payroll punya tafsir tunggal.
- Shift libur atau tanpa jadwal: setengah hari ditolak (tidak ada jangkar),
  konsisten dengan aturan ubah-shift yang mensyaratkan tanggal terjadwal.

Alternatif yang ditolak:

- Pagi/Siang generik: sederhana tapi ambigu untuk shift malam (lintas hari)
  dan shift split (pagi bisa mencakup Blok 1 + sebagian Blok 2). Biaya
  sengketa HR lebih besar dari hemat implementasinya.
- Rentang jam eksplisit (mis. 08:00-12:00): itu hourly dengan nama lain,
  dan spike menetapkan hourly sebagai batas eksplisit, bukan target.

## Sketsa migrasi (aditif, kompatibel mundur)

Asumsi: tabel request di backend yang melayani `POST /hris/requests`
(kode server tidak ada di repo ini, kontrak web-nya `PengajuanBody`).

1. Tambah kolom nullable: `durasi VARCHAR(4) NULL` (nilai `FULL`/`HALF`) dan
   `sesi VARCHAR(16) NULL` (nilai `SEBELUM_JEDA`/`SESUDAH_JEDA`, hanya bermakna
   bila `durasi = 'HALF'`). Nullable agar klien lama yang tidak mengirim
   kolom ini tetap lolos insert.
2. Backfill satu kali: `SET durasi = 'FULL'` untuk semua baris historis yang
   NULL. Sesudah backfill sukses, pasang default server `FULL` untuk request
   baru tanpa kolom ini.
3. Batas CHECK: `(durasi = 'FULL' AND sesi IS NULL) OR (durasi = 'HALF' AND
   sesi IN ('SEBELUM_JEDA','SESUDAH_JEDA'))`. Baris HALF wajib satu tanggal
   (`dari = sampai`) dan tanggal itu hari kerja (lihat matriks).
4. Potongan saldo: HALF memotong 0,5 hari. `sisaSaldo` dan tampilan saldo
   perlu format `id-ID` (koma desimal, mis. "0,5 hari").
5. Rollback: hapus CHECK, hapus kolom. Kode lama mengabaikan kolom tambahan,
   jadi rollback aman selama klien baru diperlakukan sebagai klien lama
   (HALF ditolak anggun bila kolom hilang).

Estimasi kasar: migrasi + validasi server kecil (satu tabel, satu endpoint),
pekerjaan besar ada di UX form dan aturan potong 0,5 di rekap.

## Matriks peringatan vs blokir (copy draft Indonesia)

Pola tiruan `FormUbahShift`: blokir = `setSalah` + tahan di langkah berjalan
(menyerupai `lanjut()`), peringatan = kotak konteks non-blokir + tombol kirim
tetap aktif (menyerupai kotak kuning ringkasan di `FormIzinCuti` langkah 1).

| Kondisi | Aksi | Copy draft |
|---|---|---|
| Rentang bertumpuk pengajuan aktif milik sendiri (status MENUNGGU, MENUNGGU_HRD, DISETUJUI) | BLOKIR | "Tanggal ini sudah ada pengajuan aktif ([jenis] [rentang]). Batalkan pengajuan lama dulu sebelum mengajukan lagi." |
| HALF lebih dari satu tanggal (`sampai` beda dari `dari`) | BLOKIR | "Setengah hari hanya untuk satu tanggal. Samakan kolom Sampai dengan Dari atau kosongkan Sampai." |
| HALF tepat di hari libur (NASIONAL, PERUSAHAAN yang diimpor, atau roster libur) | BLOKIR | "Tanggal ini hari libur ([nama libur]). Setengah hari hanya untuk hari kerja." |
| Rentang (FULL) melewati hari libur tetapi masih ada hari kerja tersisa | PERINGATAN, boleh lanjut | "Rentang ini melewati libur: [nama libur, tanggal]. Hari libur tidak memotong saldo. Potongan Anda tetap [N] hari. Lanjut kirim?" |
| Saldo kurang termasuk potongan 0,5 | BLOKIR (sudah ada `saldo_kurang`) | "Saldo tidak cukup untuk pengajuan ini. Sisa [N] hari." |

Catatan desain: cek tumpang-tindih klien (via riwayat milik sendiri) hanya
peringatan dini. Keputusan otoritatif tetap di server dengan kode error baru
(mis. `rentang_bentrok`) yang dipetakan di `errors.ts`, karena data bisa
berubah antar muat halaman (alasan yang sama dengan `version_conflict`).

Referensi Talenta: bottom sheet DUPLICATE/CONFLICT/OVERLAP mereka dipetakan ke
komponen `LembarBawah` yang sudah ada (dipakai `LembarHasilAbsen` untuk kasus
duplikat), jadi pola tampilannya tidak perlu komponen baru.

## Mengapa hourly ditunda (rasional batas)

1. Hourly butuh jangkar jam per orang per hari (blok shift + toleransi
   `pulangLewatMenit` + `durasiKerja` cadangan), bukan sekadar paruh hari.
   Itu tiga sumber kebenaran jam yang hari ini belum disatukan.
2. Saldo hari ini bilangan hari (`Pengajuan.hari: number`, rekap memakai
   `p.hari`). 0,5 adalah langkah terkecil yang muat tanpa mengubah aritmetika
   saldo ke menit. Hourly memaksa saldo menit dan migrasi historis yang jauh
   lebih besar.
3. Model sesi yang direkomendasikan (berbasis jeda blok) menjaga pintu tetap
   terbuka: sesi kelak bisa diurai jadi rentang jam tanpa mengubah kontrak
   `durasi`/`sesi`. Menolak jam eksplisit sekarang bukan menolak hourly
   selamanya.

## Pertanyaan terbuka untuk owner

1. Model sesi: SEBELUM/SESUDAH_JEDA atau Pagi/Siang generik?
   Rekomendasi: SEBELUM/SESUDAH_JEDA (eksak untuk split-shift).
   Biaya jika salah: Pagi/Siang ambigu di shift malam dan split, memicu
   sengketa HR dan migrasi ulang nilai `sesi`.
2. Rentang melewati libur: tolak atau peringatkan?
   Rekomendasi: peringatkan dan izinkan (libur dikecualikan dari potongan
   oleh `hitungHariKerja` yang sudah ada).
   Biaya jika salah: menolak mengganggu pengajuan sah yang melintasi cuti
   bersama; mengizinkan tanpa peringatan membuat HR kebanjiran klarifikasi.
3. Setengah hari mendahului hourly, konfirmasi?
   Rekomendasi: ya, hourly tetap non-target.
   Biaya jika salah: membangun hourly sekarang melipatgandakan permukaan
   validasi, saldo menit, dan aturan payroll dalam satu rilis.
4. HALF berlaku untuk CUTI/PH saja atau termasuk IZIN?
   Rekomendasi: CUTI/PH dulu (berjangkar saldo), IZIN tetap sehari penuh
   (IZIN tanpa saldo dan terikat alur bukti foto).
   Biaya jika salah: HALF untuk IZIN mempersulit penandaan absen tanpa
   jangkar potong yang jelas.
5. Format potongan 0,5 mengikuti locale `id-ID` ("0,5 hari")?
   Rekomendasi: ya, konsisten dengan `Intl.DateTimeFormat('id-ID')` yang
   dipakai form.
   Biaya jika salah: kecil, hanya kebingungan tampil ("0.5" vs "0,5").
