# Rencana komponen gaji dan layar Struktur gaji

**Tujuan:** HR bisa memakai komponen gaji sesuai surat penawaran, mengatur komponen mana yang dibayar saat cuti atau tidak masuk, dan mengisi tarif uang makan per orang, tanpa perubahan kode setiap kali aturannya berubah.

**Pembaca:** agen pelaksana dan peninjau yang tidak punya konteks percakapan. Kalau kode tidak cocok dengan rencana ini, ikuti "Kapan harus berhenti".

**Repo:** `laksamana-api` dan `laksamana-hris`, berdampingan di `/home/dwipapap/Projek/laksamana`. Titik awal: `origin/main` terbaru tiap repo.

**Status:** Tahap 0 sampai 3 selesai dan sudah di `main`. Tahap 4 selesai ditulis di branch `feat/gaji-tengah-bulan` (kedua repo), menunggu tinjauan owner dan Tim B untuk migrasinya.

## Prinsip

1. **Pakai yang sudah ada.** Jangan membuat tabel baru selama struktur yang ada cukup.
2. **Bilangan lama tidak berubah sendiri.** Dengan pengaturan bawaan, hasil run harus identik dengan sekarang, kecuali untuk komponen yang owner tetapkan berbeda.
3. **Slip terkunci tidak pernah berubah.** Slip lama dibaca dan dicetak dari kolom lama.
4. **Satu mesin hitung.** Angka di layar berasal dari server.

## Keputusan owner

| No | Keputusan |
|---|---|
| K1 | Komponen dan aturannya diatur lewat pengaturan HRIS, bukan ditulis di kode |
| K2 | Uang makan per hari hadir, tidak dibayar saat cuti, izin, atau alpa. Tarifnya bisa berbeda per orang |
| K3 | TJ kerajinan mengikuti hari hadir sebagai nilai awal, dan dibayar sebagai uang ke rekening |
| K4 | Komponen penawaran saat ini: pokok, uang makan, TJ kesehatan, TJ project, TJ kerajinan, TJ service charge |
| K5 | Belum ada contoh kontrak 1 tahun, jadi aturan selain uang makan adalah nilai awal yang bisa diubah HR |

## Yang sudah ada dan dipakai ulang

| Kebutuhan | Fitur yang ada | Tindakan |
|---|---|---|
| Daftar tunjangan per orang | `hris_gaji_struktur.tunjangan` JSON `[{nama, nominal, kena_pajak, kena_bpjs}]`, nama bebas, maksimal 20 baris | Tambah `kode`, tanpa migrasi |
| Perubahan gaji | `hris_gaji_perubahan`, bentuk baris sama, berlaku per bulan | Otomatis ikut bentuk baris baru |
| Pengaturan berversi | `hris_payroll_pengaturan`, `versi_pengaturan` masuk `sidik_draf` | Tambah kunci `komponenGaji`. Perubahan aturan otomatis menggugurkan persetujuan draf |
| Hitungan hari per jenis | `ringkasTotal`: `hadir`, `cuti`, `ph`, `izin_dibayar`, `izin_tak_dibayar`, `alpa_hari`, `akan_datang`, `hari_dibayar`, `hari_kerja` | Dipakai sebagai dasar faktor per komponen |
| Uang makan | `HrisMealService::barisUntuk`: hari MASUK VALID × tarif divisi/grade | Tambah tarif per orang di depan tarif divisi |
| Service charge | `tambahan` per orang per bulan di Run | Dipakai apa adanya, hanya menambah pilihan nama |
| Denda training | `dendaProbation` (`aktif`, `telatPerKejadian`, `alpaPerHari`) | Sudah bisa diatur, tidak perlu fitur baru |
| Status training | `status_kerja = PROBATION`, tampil "Probation" | Nilai tetap, hanya label |
| Mundur minggu pertama | Isian `prorata_hari` per baris di Run | Sudah bisa diisi 0 oleh HR, cukup ditambah petunjuk |
| Peringatan alpa | `HrisPerhatianService` | Tambah satu jenis peringatan |
| Kontrak habis | `akhir_kontrak` dan daftar tindak lanjut Karyawan | Tidak diubah, urusan F13 |
| Pilih orang, isi massal, simulasi | `PayrollStruktur`, `PayrollStrukturMassal`, `hitungGaji` lokal | Disusun ulang di Tahap 2 |

## Kesenjangan yang harus ditutup

1. `emberUntuk()` mengelompokkan tunjangan dari kata di namanya. Nama selain jabatan, makan, hadir, dan transport masuk "jabatan".
2. `strukturEngine()` memaksa kelompok makan bernilai 0. Tunjangan bernama "TJ Kerajinan (Voucher Makan)" akan hilang dari gaji tanpa peringatan. `keluarBulanIni()` juga mengeluarkannya dari upah harian.
3. `HrisPayrollHitung::hitung()` memakai satu `faktorProrata` untuk semua komponen.
4. `potret()`, Run, slip, ekspor, dan layar memakai kolom tetap: `tunjangan_jabatan`, `transport_makan`, `tunjangan_kehadiran`.
5. `lib/payroll/hitung.ts` menyalin rumus server untuk simulasi di layar, sehingga bisa berbeda dari server.
6. `HrisPayrollHitung` belum bisa menghitung pergantian paket di tengah bulan.

## Model

### Katalog di `komponenGaji`

```json
[
  { "kode": "kesehatan", "nama": "TJ Kesehatan", "aktif": true, "dibayar_saat": ["cuti", "ph", "izin_dibayar"] },
  { "kode": "project", "nama": "TJ Project", "aktif": true, "dibayar_saat": ["cuti", "ph", "izin_dibayar"] },
  { "kode": "kerajinan", "nama": "TJ Kerajinan", "aktif": true, "dibayar_saat": [] }
]
```

- `pokok` selalu ada, dan dibayar saat cuti, PH, dan izin dibayar.
- `makan` selalu per hari hadir, tanpa pilihan centang.
- `jabatan`, `transport`, dan `kehadiran` tetap ada di katalog bawaan dengan `dibayar_saat` lengkap, sehingga hasil lama tidak berubah.
- `dibayar_saat` hanya boleh berisi `cuti`, `ph`, `izin_dibayar`. Alpa dan izin tak dibayar tidak pernah dibayar.
- `kode` tidak boleh berubah setelah dipakai. Komponen yang tidak dipakai lagi dibuat `aktif: false`, tidak dihapus.

### Baris tunjangan per orang

```json
{ "kode": "kerajinan", "nama": "TJ Kerajinan", "nominal": 100000, "kena_pajak": true, "kena_bpjs": true }
{ "kode": "makan", "nama": "Uang makan", "nominal": 0, "tarif_harian": 20000, "kena_pajak": false, "kena_bpjs": false }
```

Baris lama tanpa `kode` dipetakan dengan `emberUntuk()` hanya saat dibaca, jadi data lama tidak perlu dimigrasi. Nama yang tidak dikenal tetap ke `jabatan`, seperti sekarang.

### Rumus per komponen

```text
hari_tidak_dibayar = jumlah hari cuti, ph, izin_dibayar yang tidak ada di dibayar_saat
hari_komponen      = max(0, hari_dibayar - hari_tidak_dibayar)
nilai              = nominal × min(hari_komponen, hari_kerja) / hari_kerja
```

`hari_dibayar` tetap keluaran `kehadiranEfektif`, sehingga koreksi HR di Run dan `akan_datang` tetap berlaku. Hanya `rincian` dari rekap yang memberi jumlah per jenis. Mengoreksi `hadir`, `telat_kali`, atau `alpa_hari` tidak mematikan aturan per komponen. Kalau rincian tidak ada, atau HR mengisi `prorata_hari` atau `hari_kerja`, semua komponen memakai `hari_dibayar` yang berlaku.

Baris lama tanpa `kode` dihitung per kelompok seperti sekarang: nominal dijumlah dulu lalu dibulatkan, dan bendera pajak serta BPJS berlaku untuk seluruh kelompok. Ini menjaga angka dan `sidik_draf` tetap sama.

Uang makan: `tarif_harian` per orang kalau terisi, lalu `nominalUntuk()` seperti sekarang.

## Tahapan

### Tahap 0: kunci perilaku sekarang

Tanpa perubahan fitur.

1. Tes dari `SkenarioSiklusGaji`: total Oktober tetap Rp21.795.000, per orang, pada draf, slip, dan file bank.
2. Tes baris lama tanpa `kode` memberi angka yang sama, termasuk `sidik_draf` bila `versi_pengaturan` sama.

### Tahap 1: mesin gaji

1. `HrisPayrollStrukturService`: kunci `komponenGaji` beserta validasinya. `bersihTunjangan` menerima `kode` dan `tarif_harian`.
2. `HrisPayrollHitung`: faktor per komponen, dan keluaran `komponen: [{kode, nama, nilai}]`. Pajak dan BPJS dihitung dari nilai per komponen sesuai bendera `kena_pajak` dan `kena_bpjs`.
3. `HrisPayrollRunService`: `tunjangan_jabatan`, `transport_makan`, dan `tunjangan_kehadiran` tetap diisi sebagai jumlah per kelompok, supaya ekspor, file bank, dan slip lama tetap jalan. `potret()` menambah `komponen`.
4. `HrisMealService`: tarif per orang. Rekap Uang makan menampilkan tarif yang benar-benar dipakai.
5. Tutup kesenjangan 2: baris berkode `kerajinan` tidak boleh hilang walaupun namanya memuat "makan". `kompensasi cuti` memakai `kode`.
6. `POST /hris/payroll/struktur/simulasi`: masukan gaji dan hari, keluaran rincian dan THP dari mesin server, tanpa menulis data.

Uji: kasus cuti, PH, izin, dan alpa per komponen; koreksi manual di Run; tarif makan per orang; pajak dan BPJS tetap benar saat dinyalakan.

### Tahap 2: layar

Ide tampilan dibuat dulu oleh Antigravity dan dipilih owner sebelum dibangun.

1. **Pengaturan payroll:** bagian "Komponen gaji" dengan tabel komponen dan centang per jenis hari, serta peringatan bahwa draf harus disetujui ulang.
2. **Struktur gaji:** susunan mengikuti surat penawaran.

```text
Daftar karyawan        | Nama · Jabatan · Divisi · Status
[cari] [divisi]        |
Belum diisi ●          | Gaji tetap
Sudah diisi ✓          |   pokok dan tunjangan, tiap baris berlabel aturan cutinya
                       | Uang makan: tarif per hari, perkiraan × hari kerja
                       | Total penawaran, untuk dicocokkan dengan surat
                       | Simulasi: hari kerja, hadir, cuti, alpa → rincian dan THP
                       | Perubahan terjadwal
                       | Rekening dan status
```

3. **Isi massal:** kolom mengikuti katalog aktif.
4. **Run:** kolom komponen mengikuti data, dengan petunjuk mengisi service charge di `tambahan` dan pembayaran 0 untuk unpaid training.
5. Simulasi memakai endpoint Tahap 1. `hitungGaji` lokal dihapus setelah tidak dipakai.
6. Centang pajak dan BPJS tetap tersembunyi selama keduanya mati.

### Tahap 3: slip dan laporan

1. Layar slip dan PDF menampilkan `komponen` kalau ada, dan kolom lama kalau tidak ada.
2. Ekspor Excel menambah kolom per komponen. File bank tetap kolom lama.
3. `HrisPerhatianService`: peringatan ke HR saat karyawan `PROBATION` punya alpa, dengan pesan bahwa SOP training menganggapnya gagal. Tidak ada tindakan otomatis.
4. Akses: hanya Admin HRIS yang boleh mengubah `komponenGaji`, daftar `hr`, dan daftar `finance`.

### Tahap 4: pergantian paket di tengah bulan

Contoh: training berakhir tanggal 21, kontrak mulai tanggal 22.

**Status:** ditulis, diuji lokal, belum dirilis. Perlu satu migrasi `core` (kolom nullable `berlaku_tanggal` di `hris_gaji_perubahan`, tinjauan Tim B). Baris lama berisi `NULL`, artinya berlaku penuh mulai `berlaku_bulan`, jadi angka dan `sidik_draf` semua orang yang tidak punya perubahan bertanggal tetap sama.

**Keputusan owner:** sebaiknya prorata, dan bisa diatur lewat pengaturan `pergantianGaji`: `prorata` (bawaan) atau `bulan_berikutnya`. Hanya Admin Modul HRIS yang boleh mengubahnya; mengubahnya menulis versi pengaturan baru dan menggugurkan persetujuan draf.

**Rumus (prorata, tanggal berlaku lebih dari 1):**

```text
hari_dibayar_s = hadir_s + cuti_s + ph_s + izin_dibayar_s + akan_datang_s       s = lama (sebelum tanggal), baru (mulai tanggal)
pokok          = bulatkan( jumlah_s  pokok_s x hari_dibayar_s / hari_kerja )
komponen k     = bulatkan( jumlah_s  nominal_k,s x max(0, hari_dibayar_s - hari_tidak_dibayar_k,s) / hari_kerja )
uang makan     = jumlah_s  hari_hadir_s x tarif_harian_s
```

`hari_kerja` adalah penyebut sebulan yang sama seperti sekarang, dan dua bagian satu komponen dijumlah sebelum dibulatkan, jadi paket yang sama di dua sisi memberi angka yang sama dengan tanpa pergantian. Komponen yang hanya ada di satu paket dibayar untuk hari paket itu saja. Contoh Oktober 2026 (27 hari kerja, 18 hari lama, 9 hari baru): pokok 2.700.000 lalu 3.240.000 menjadi 2.880.000; TJ Kesehatan 270.000 lalu 540.000 menjadi 360.000.

**Yang diputuskan sendiri saat membangun** (owner boleh membalik):

| Bagian | Keputusan | Alasan |
|---|---|---|
| THR | Satu bulan paket di akhir bulan (paket baru), tanpa campuran. Dengan `bulan_berikutnya`: paket lama | Sama dengan perubahan bertanggal 1 yang sudah ada: THR mengikuti gaji terakhir |
| PPh 21 | Bruto = jumlah bagian kena pajak, bendera `kena_pajak` tiap paket berlaku pada harinya sendiri; gross-up TER tetap sekali untuk sebulan | Bendera bisa beda antar paket |
| BPJS | Upah = pokok + bagian kena BPJS, bendera per paket, batas upah sama | Sama |
| Denda training | Per kejadian, dihitung untuk sebulan penuh | Denda tetap per kejadian tidak bergantung paket |
| Kompensasi cuti | Upah harian membaca paket akhir bulan | Saran saja, HR yang menambahkan |
| Uang makan | `tarif_harian` paket yang berlaku pada tanggal hadir. Tarif dari tabel divisi atau grade tetap satu nilai sebulan (dibaca tanggal 28) | Tidak mengubah angka orang lain |
| Masuk atau keluar di bulan itu | Dibayar terhadap `hari_kerja`-nya sendiri. Yang tidak bekerja sama sekali di salah satu sisi tanggal dibayar dengan paket sisi lain, tanpa penanda | Tidak ada yang perlu dibagi |
| Koreksi manual HR (`prorata_hari`, `hari_kerja`, atau `hadir` yang menggeser hari dibayar) | Tidak ditebak. Sebulan penuh dibayar dengan paket **lama**, baris diberi `pergantian_gaji_tertahan`, draf memberi `peringatan.pergantian_gaji`. Selisihnya bisa dibayar lewat rapel | Sama dengan `bulan_berikutnya` untuk bulan itu, dan kekurangan bisa disusul, kelebihan sulit ditarik |
| Rincian per tanggal tidak ada (orang tanpa jadwal atau tanpa data Karyawan) | Sama dengan koreksi manual, `alasan: tanpa_rincian` | Sama |
| Peringatan dan penguncian | Peringatan tidak memblokir kunci | HR bisa sengaja mengisi koreksi |
| Simulasi | Menghitung satu paket saja. Kalimat itu tampil di layar simulasi dan ada di dokumen API | Dua paket butuh dua struktur dan hari per segmen: terlalu rumit untuk perkiraan |

**Yang berubah di tiap sisi:**

- API: migrasi `2026_11_06_120000_add_berlaku_tanggal_to_hris_gaji_perubahan`; `HrisPayrollStrukturService` (`paketBulan`, aturan `pergantianGaji`, `berlaku_tanggal` di `jadwalkanPerubahan`); `HrisRekapAbsensiService` (`ringkasanGajiLengkap`, `totalRentang`); `HrisMealService`; `HrisPayrollHitung` (`komponenTunggal` dipindah apa adanya, `komponenPergantian` baru); `HrisPayrollRunService` (segmen, peringatan, sidik, slip beku); slip PDF.
- Web: `PerubahanGajiPanel` (tanggal bila prorata, bulan bila `bulan_berikutnya`), kartu `PengaturanPergantianGaji`, penanda dan peringatan di Run, keterangan di layar slip, kalimat simulasi.
- Dokumen: `docs/api/hris.md`, `docs/api/openapi.json`, `docs/db/hris.md`, `docs/modules/payroll-hris.md`.

**Bukti:** kasus emas dari mesin `origin/main` (`tests/Fixtures/hris/mesin-gaji-emas.json`), perbandingan 60.000 kasus acak mesin lama dan baru tanpa pergantian (tanpa beda), `PergantianGajiTest` (skenario dengan hitungan tangan di komentar), dan pin kontrak di `tests/Unit/HrisOpenApiTest.php`.

## Di luar cakupan

F11 saldo cuti (setengah hari, prorata jatah, sisa terbawa, cuti wajib), F13 arsip kontrak, F12 delegasi, perhitungan poin service charge, jenis hari sakit (issue #347).

## Aturan kerja

- Jangan menulis ke data dev atau produksi. Uji hanya memakai data palsu. `laksamana-office` hanya dibaca.
- Satu tahap satu PR per repo, API lebih dulu. Commit tanpa trailer `Co-Authored-By`. Owner memutuskan merge.
- Jangan mengirim surat penawaran atau data gaji orang sungguhan ke layanan lain. Pakai angka contoh.
- Antislop mode: during.
- Tes API lewat Docker dengan `lm-php84-test`: `php artisan test tests/Feature/Hris` dan `--testsuite=Unit`. Kegagalan lama yang dikenal: `B5RekrutmenTest`, `RosterKelengkapanTest`.
- Setelah `openapi.json` berubah: `pnpm gen:api`, lalu `pnpm --filter @laksamana/api gen:api:check`.

## Catatan rilis

- Tahap 1 sampai 3 tidak butuh migrasi. Tahap 4 butuh satu migrasi aditif (`berlaku_tanggal`, nullable); jalankan lebih dulu di dev, lalu produksi.
- Draf yang sudah disetujui gugur saat `komponenGaji` pertama kali diubah. Sebaiknya rilis di luar masa penyusunan gaji.
- Setelah Tahap 4 dirilis, `pergantianGaji` bernilai `prorata` tanpa HR menyimpan apa pun, tetapi tidak ada baris lama yang punya tanggal, jadi tidak ada angka atau persetujuan yang berubah. Perubahan bertanggal baru yang HR isi setelah itu dibayar per tanggal.
- Setelah rilis, HR mengisi kode komponen per karyawan. Sebelum itu, angka tetap seperti sekarang.
- Mengubah aturan mengubah gaji. Coba satu bulan sampai tahap draf dulu, lalu cocokkan dengan hitungan HR.

## Kapan harus berhenti

Berhenti dan tanya owner kalau:

- Hasil Tahap 0 berubah dan penyebabnya bukan kesalahan tes.
- Sebuah tahap ternyata butuh migrasi di luar Tahap 4.
- Perubahan akan menggugurkan persetujuan atau mengubah slip tanpa HR mengubah pengaturan.
- Rincian hari dari rekap tidak cukup untuk rumus per komponen.
