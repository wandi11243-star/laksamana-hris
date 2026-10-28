# Spike 022: Lampiran untuk CUTI/PH dan aturan cuti Indonesia sebagai data (laporan investigasi)

Tanggal: 2026-10-28. Worktree baca: `/tmp/opencode/hris-013`, basis `522accf`.
Tidak ada file produksi yang diubah untuk spike ini.

## Ringkasan eksekutif

Tiga klaim latar spike terverifikasi benar di worktree:

1. Form pengajuan mewajibkan lampiran hanya untuk IZIN (`FormIzinCuti.tsx:34`).
2. Kontrak sudah mendukung lampiran untuk semua jenis (`PengajuanBody` + `Pengajuan.ada_lampiran`, tanpa batasan jenis).
3. Preseden aturan-sebagai-data sudah jalan di repo (`libur-2027.ts` + `ImporLibur`).

STOP condition tidak terpicu: gate lampiran murni UI, tidak ada penegakan
backend di worktree ini (bukti di bagian Bukti). Drift: tidak ada, semua nomor
baris acuan cocok.

## Bukti (hasil evidence pass)

1. `apps/web/src/halaman/pengajuan/FormIzinCuti.tsx:34`
   `validDetail = Boolean(alasan.trim()) && (jenis !== 'IZIN' || lampiran !== null)`.
   Gate kedua di `:122-125` (`lanjut()`): `if (jenis === 'IZIN' && !lampiran)`
   dengan pesan "IZIN wajib melampirkan bukti foto." CUTI dan PH tidak pernah
   ditanya lampiran: state `lampiran` (`:29`) hanya dikirim bila ada (`:93-96`)
   dan blok foto (`:257-279`) plus baris Tinjau (`:290-301`) dirender hanya
   untuk IZIN. Jadi pembatasan ini 100 persen UI.
2. `packages/api/src/types.ts:338-340`
   `Pengajuan { ada_lampiran, lampiran_nama, lampiran_url }` tanpa syarat jenis.
   `:350-357` `PengajuanBody { jenis, dari, sampai?, alasan, lampiran?,
   lampiran_nama? }`: lampiran opsional untuk semua jenis, tidak ada validasi
   per jenis di sisi kontrak.
3. `packages/api/src/generated.ts` sekitar baris 1061
   Endpoint `GET /api/v1/hris/requests/{id}/lampiran` ("Request attachment
   (scoped)") ada per id pengajuan, tidak dibatasi jenis. Bukti unduh di UI
   sudah dipakai daftar transaksi (`2026-10-28-pengajuan-transaksi-lanjutan.md:55`:
   dialog tampilkan `ada_lampiran` + unduh untuk CUTI/PH/IZIN).
4. Tidak ada penegakan backend di repo ini: grep
   `IZIN.*lampiran|lampiran.*IZIN|wajib.*bukti` di seluruh worktree hanya kena
   `FormIzinCuti.tsx` dan dokumen rencana. Repo ini hanya membawa kontrak
   frontend (`packages/api` = tipe + hasil openapi-typescript); validasi server
   yang sebenarnya tinggal di `laksamana-api` dan di luar lingkup spike baca ini.
   Kesimpulan: membuka lampiran untuk CUTI/PH adalah perubahan UI murni,
   tanpa perubahan kontrak.
5. `apps/web/src/lib/data/libur-2027.ts:12-42`
   `liburNasional2027` (18 tanggal, sumber SKB 3 Menteri, Setneg) dan
   `cutiBersama2027` (8 tanggal) hidup sebagai data di repo, bukan kode cabang.
6. `apps/web/src/halaman/kelola/ImporLibur.tsx:45-48, 168-179`
   Preseden pola aturan-sebagai-data: seed bawaan + unggah/tempel + pratinjau
   sebelum simpan, dengan checkbox "Sertakan cuti bersama" plus catatan "Cuti
   bersama tidak wajib untuk swasta". Seed cuti sebagai data tinggal meniru
   pola ini: data bawaan + pratinjau + opt-in eksplisit.
7. Sanity check baca-saja: `pnpm --filter web exec tsc --noEmit -p tsconfig.json`
   keluar exit 0 di kode yang tidak disentuh.

## Draft kebijakan lampiran per jenis (minta putusan owner)

Aturan main yang diusulkan: lampiran = bukti SKD/audit (sakit, lahiran, nikah,
kematian, ibadah), bukan syarat seragam. Tiap baris butuh centang owner sebelum
dibangun.

| Centang owner | Jenis | Bukti yang diminta | Wajib / opsional | Catatan |
|---|---|---|---|---|
| [x] diputus (bukti: `FormIzinCuti.tsx:34,122-125`) | IZIN | Foto bukti (kamera, pola `Kamera`/`jepret` yang ada) | Wajib | Perilaku hari ini, tidak berubah |
| [ ] | CUTI tahunan | Tanpa lampiran | Opsional bila diisi | UI slice: buka field lampiran yang sama, tidak wajib |
| [ ] | PH (pengganti) | Tanpa lampiran | Opsional bila diisi | Idem CUTI; FIFO dibahas di tabel potongan |
| [ ] | Sakit + SKD | Surat keterangan dokter (SKD) | Wajib bila > 1 hari, opsional 1 hari | Ini celah kepatuhan hari ini: sakit lewat jalur IZIN/CUTI tanpa SKD |
| [ ] | Melahirkan | Surat lahir / SKD RS | Wajib | Durasi ikut UU, bukan saldo tahunan |
| [ ] | Menikah | Buku nikah / undangan resmi | Wajib | Jatah hari butuh putusan (lihat tabel potongan) |
| [ ] | Kematian keluarga | Surat kematian | Wajib | Idem menikah |
| [ ] | Haid | Tanpa lampiran (pernyataan) | Tanpa lampiran | Privasi: jangan minta foto/bukti medis |
| [ ] | Haji / Umrah | Bukti travel / visa | Wajib | Jatah panjang, di luar tahunan |
| [ ] | Cuti bersama | Tanpa lampiran | Tanpa lampiran | Ditetapkan SKB + opt-in kantor, bukan bukti per orang |
| [ ] | Unpaid (tanpa upah) | Alasan tertulis saja | Tanpa lampiran | Bukti tidak relevan karena tidak dibayar |

Pengecualian tetap: tidak ada label Inggris di UI, semua teks Indonesia
(`src/copy` atau string inline Indonesia seperti pola yang ada).

## Draft tabel potongan (minta putusan owner, baris MED berisiko payroll)

Salah default potongan kena payroll. Setiap baris MED wajib ditandatangani
owner sebelum masuk rencana build.

| Centang owner | Jenis | Potong dari | Semantik yang diusulkan | Risiko |
|---|---|---|---|---|
| [ ] | Tahunan (12 hari) | Saldo CUTI | Jatah 12 per tahun, sisa hangus akhir tahun | RENDAH |
| [ ] MED | Sakit + SKD | Tidak potong CUTI bila SKD valid | Sakit berbayar di luar jatah tahunan; tanpa SKD valid potong CUTI | MED: definisi "berbayar" kena payroll |
| [ ] MED | Melahirkan | Tidak potong CUTI | 3 bulan ikut UU Ketenagakerjaan, dibayar penuh | MED: durasi dan tarif upah putusan owner + backend |
| [ ] | Menikah | Jatah khusus (misal 3 hari), tidak potong tahunan | Di luar saldo CUTI | RENDAH bila jatah disetujui |
| [ ] | Kematian keluarga | Jatah khusus (misal 2 hari), tidak potong tahunan | Di luar saldo CUTI | RENDAH bila jatah disetujui |
| [ ] | Haid | Tidak potong CUTI (2 hari pertama) | Berbayar, tanpa lampiran | RENDAH, catat batas hari per bulan |
| [ ] MED | Haji / Umrah | Tidak potong CUTI | Sekali per masa kerja, durasi ikut ketentuan perusahaan | MED: durasi panjang kena payroll |
| [ ] MED | Cuti bersama | Potong jatah tahunan | Mengurangi saldo CUTI 12; kantor yang tidak ikut (opt-in `ImporLibur`) tidak motong | MED: salah set opt-in = potong gaji massal |
| [ ] MED | Unpaid | Potong harian (upah harian) | Tidak menyentuh saldo; potong upah per hari kerja (`hitungHariKerja`) | MED: tarif harian putusan payroll |
| [ ] | PH (pengganti) | Saldo PH, FIFO | Pakai saldo kedaluwarsa terdekat dulu (`hangus_dekat` di `SaldoMe` sudah ada, `types.ts:308`); hangus lewat tanggal | RENDAH: FIFO hanya urutan pakai, bukan tarif |

Yang sudah diputus dengan bukti: FIFO PH membaca `hangus_dekat`
(`types.ts:308`) dan `hitungHariKerja` mengecualikan NASIONAL + roster libur
(`FormIzinCuti.tsx:67-70`). Sisanya menunggu centang owner.

## Batas irisan UI (bisa jalan duluan, tanpa tunggu seed backend)

1. Aditif saja: di `FormIzinCuti.tsx` langkah 2, tampilkan blok foto yang sama
   (`:257-279`) untuk CUTI/PH sebagai field opsional, dan baris Tinjau
   (`:290-301`) bila lampiran diisi. Tidak ada perubahan bentuk body POST:
   `lampiran`/`lampiran_nama` sudah dikirim bila ada (`:93-96`).
2. Gerbang flag kebijakan: field baru tampil hanya bila flag per jenis aktif
   (prop atau konstanta kebijakan per jenis, default mati sampai owner centang
   tabel di atas). IZIN tidak berubah.
3. Mandiri dari seed backend: kontrak sudah dukung (`PengajuanBody`,
   endpoint lampiran per id), jadi irisan UI tidak menunggu seeding data
   cuti bersama/unpaid.
4. Pola yang dipakai ulang: komponen `Kamera`/`jepret`, pesan `setSalah`,
   copy Indonesia. Tidak ada komponen unggah baru.

## Bukan tujuan (non-goals eksplisit)

1. Mesin kebijakan generik (`hris_timeoff_policies`): tetap desain di balik
   flag, bukan spike ini. Seed cukup sebagai data.
2. Keputusan tarif payroll (upah harian unpaid, definisi sakit berbayar,
   durasi melahirkan/haji): milik owner + backend `laksamana-api`.
3. Campur roster dan cuti: tidak ada perubahan roster, shift, atau jadwal.
4. Label Inggris: semua label UI tetap Indonesia.
