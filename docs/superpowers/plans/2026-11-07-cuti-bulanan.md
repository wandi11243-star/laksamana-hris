# Rencana jatah cuti bulanan dan pencairan sisa cuti

**Tujuan:** saldo cuti bertambah otomatis tiap bulan setelah karyawan lulus probation, sisanya terbawa, dan HR bisa mengusulkan pencairan sisa cuti lewat run payroll.

**Pembaca:** agen pelaksana dan peninjau yang tidak punya konteks percakapan. Kalau kode tidak cocok dengan rencana ini, berhenti dan laporkan, jangan menebak.

**Repo:** `laksamana-api` dan `laksamana-hris`, berdampingan di `/home/dwipapap/Projek/laksamana`. Titik awal: `origin/main` terbaru tiap repo (saat ditulis: api `8c74d7c`, hris `b72d54c`).

**Status:** belum dikerjakan.

## Prinsip

1. **Pakai yang sudah ada.** Tidak ada tabel atau migrasi baru. Setelan masuk `HrisSettingsService`, saldo masuk buku `hris_saldo_mutasi`, pencairan memakai `kompensasi_cuti_hari`.
2. **Mati sampai dinyalakan.** Setelah deploy, tidak ada saldo yang bertambah sampai HR menyalakan setelannya. Kalau langsung jalan, saldo bisa dobel bagi orang yang sudah diisi manual.
3. **Tidak menebak.** Data karyawan yang janggal tidak diberi saldo. HR mendapat peringatan.
4. **Uang tidak keluar otomatis.** Pencairan hanya usulan. HR memilih, Finance memeriksa, pemilik mengunci.
5. **Saldo tidak pernah dihanguskan otomatis.**

## Keputusan owner

| No | Keputusan |
|---|---|
| K1 | Jatah sama untuk semua orang |
| K2 | Selama probation belum dapat. Setelah lulus, +1 hari tiap tanggal 1 |
| K3 | Sisa cuti terbawa ke tahun berikutnya |
| K4 | Pencairan sisa cuti menjadi uang adalah setelan, nyala atau mati |
| K5 | Cuti bersama tidak memotong saldo. Tidak perlu fitur baru |
| K6 | Saldo awal karyawan lama diisi HR sekali lewat impor, tanpa hitung mundur oleh sistem |
| K7 | Kontrak dan Tetap dapat. Probation dan Magang tidak |
| K8 | Akhir probation kosong atau lewat tapi status masih Probation: saldo tidak diisi, HR diberi peringatan |
| K9 | Usulan pencairan muncul di Run Januari, nilainya memakai `upah_harian` yang sama dengan kompensasi karyawan keluar |
| K10 | Setengah hari dan cuti wajib berturut tidak dikerjakan sekarang |

Dua penjelasan dari rencana ini, bukan keputusan owner, mohon dikoreksi kalau keliru:

- **Batas terbawa hanya berlaku saat pencairan nyala.** Saat pencairan mati, sisa terbawa tanpa batas. Saat nyala, batas wajib diisi, dan sisa di atas batas menjadi usulan. Isi 0 berarti seluruh sisa diusulkan. Sisa di atas batas yang tidak dipilih HR tetap ada di saldo.
- **Setelan pencairan hanya bisa diubah Admin Modul HRIS,** seperti katalog komponen gaji, karena menyangkut uang. Setelan pengisian bulanan boleh diubah HR.

## Aturan yang harus diikuti kode

**Setelan baru** di `HrisSettingsService::DEFAULTS` (nama mengikuti gaya `jatahCuti`):

| Kunci | Bawaan | Batas |
|---|---|---|
| `cutiBulananAktif` | `false` | boolean |
| `cutiBulananMulai` | `''` | `YYYY-MM`, wajib terisi saat aktif |
| `cutiHariPerBulan` | `1` | bilangan bulat 1 sampai 3 |
| `cutiPencairanAktif` | `false` | boolean |
| `cutiBatasTerbawa` | `null` | bilangan bulat 0 sampai 365, wajib terisi saat pencairan aktif |

**Siapa yang dapat di bulan B (tanggal `B-01`):** semua syarat ini terpenuhi.

1. `cutiBulananAktif` menyala dan `B >= cutiBulananMulai`.
2. `status_kerja` adalah `KONTRAK` atau `TETAP`.
3. Masih bekerja pada `B-01`: `tanggal_keluar` kosong atau `>= B-01`.
4. `B-01` lebih besar dari tanggal awal hak. Tanggal awal hak adalah `akhir_percobaan`, atau kalau kosong `tanggal_gabung`. Keduanya kosong: tidak dapat dan masuk peringatan.

Contoh: `akhir_percobaan` 31 Maret, pertama dapat 1 April. `akhir_percobaan` 15 April, pertama dapat 1 Mei.

**Status telat diubah.** `hris:harian` memeriksa semua bulan dari `cutiBulananMulai` sampai bulan berjalan. Kalau probation berakhir Maret tetapi HR baru mengubah status pada Juni, April sampai Juni terisi sekaligus. Bulan sebelum `cutiBulananMulai` tidak pernah diisi.

**Pencatatan.** Lewat `HrisBalanceService::earn()` dengan `jenis` `CUTI`, `sumber_tipe` `CUTI_BULANAN`, `sumber_id` `{user_id}:{YYYY-MM}`, `tanggal` `B-01`, `kedaluwarsa` `null`. Keunikan pasangan sumber itu yang mencegah dobel, termasuk kalau setelan dimatikan lalu dinyalakan lagi.

**Peringatan HR** di `HrisPerhatianService`, kode `cuti_data_kurang`, tautan ke `/kelola/karyawan`, hanya saat `cutiBulananAktif` menyala:

- Status `PROBATION`, dan `akhir_percobaan` kosong atau sudah lewat.
- Status `KONTRAK` atau `TETAP`, dan `akhir_percobaan` serta `tanggal_gabung` sama-sama kosong.

**`jatah_tahunan`.** Saat `cutiBulananAktif` menyala, `DefaultCutiEntitlement` mengembalikan `cutiHariPerBulan × 12`. Saat mati, tetap `jatahCuti`.

**Usulan pencairan** untuk `GET payroll/run/{bulan}`, kunci baru `pencairan_cuti`. Isinya hanya ada saat `cutiPencairanAktif` menyala, `bulan` adalah Januari, dan run belum terkunci:

```text
sisa_akhir_tahun = SUM(delta) CUTI dengan tanggal <= 31 Desember tahun sebelumnya
hari_usulan      = min(saldo sekarang, sisa_akhir_tahun - cutiBatasTerbawa)
```

- Hanya orang dengan `hari_usulan > 0`.
- Orang yang keluar bulan itu tidak ikut, karena sudah ada di `keluar_bulan_ini`. Satu orang tidak boleh punya dua pencairan di run yang sama, sebab `sumber_id` kompensasi hanya satu per orang per bulan.
- Baris: `{user_id, nama, sisa_akhir_tahun, batas, hari_usulan, upah_harian, usulan, ditambahkan}`.
- `upah_harian` dihitung dengan rumus di `keluarBulanIni`: pokok ditambah tunjangan tanpa uang makan, dibagi `hariKerjaSebulan`. Pindahkan rumusnya ke satu helper, jangan disalin.
- Pembayarannya memakai jalur yang sudah ada: `tambahan[{nama, nominal, kompensasi_cuti_hari}]`, dan saldo terpotong saat run dikunci.

## Tahap

### Tahap 1: pengisian bulanan (API)

- Tambah setelan dan validasinya di `HrisSettingsService`. `HrisOfficeController` menolak non-admin (403) kalau mengubah `cutiPencairanAktif` atau `cutiBatasTerbawa`.
- Tambah `HrisHarianService::beriCutiBulanan(?string $today = null)` dan panggil dari `HrisHarianCommand`.
- Ubah `DefaultCutiEntitlement`. Perbarui komentar TODO di sana dan di `CutiEntitlement`.
- Tambah peringatan `cuti_data_kurang`.
- Perbarui `docs/api/hris.md` dan `openapi.json`.

Tes wajib, di `tests/Feature/Hris`:

- Setelan mati: tidak ada saldo yang bertambah.
- Probation, Magang, dan karyawan keluar tidak dapat. Kontrak dan Tetap dapat.
- Akhir probation 31 Maret dapat 1 April. Akhir probation 15 April dapat 1 Mei.
- Dijalankan dua kali: tidak dobel.
- Status telat diubah: bulan yang terlewat terisi, tapi tidak sebelum `cutiBulananMulai`.
- Mati lalu nyala lagi: bulan yang sudah terisi tidak dobel.
- Peringatan muncul untuk data janggal, dan tidak saat setelan mati.
- HR non-admin ditolak saat mengubah setelan pencairan, tapi boleh mengubah setelan bulanan.

### Tahap 2: usulan pencairan (API)

- Pindahkan rumus `upah_harian` ke helper.
- Tambah `pencairanCuti()` di `HrisPayrollRunService`, dan kembalikan `pencairan_cuti` dari `baca()`. Run terkunci mengembalikan `[]`.

Tes wajib:

- Setelan mati, atau bulan selain Januari: kosong.
- Rumus `hari_usulan`, termasuk cuti yang terpakai di Januari sebelum run dibuka.
- Karyawan keluar bulan itu tidak ikut.
- Setelah ditambahkan ke draf dan dikunci, saldo terpotong sekali dan `ditambahkan` bernilai true.
- `keluar_bulan_ini` tetap menghasilkan angka yang sama setelah helper dipindahkan.

### Tahap 3: layar (HRIS)

- `pnpm gen:api`.
- `Pengaturan.tsx`: bagian "Jatah cuti" berisi sakelar, bulan mulai, dan hari per bulan. Beri keterangan bahwa saldo awal harus diisi dulu sebelum dinyalakan.
- `PayrollPengaturan.tsx`: bagian "Pencairan sisa cuti", hanya bisa diubah saat `bolehAturKomponen`.
- `PayrollRun.tsx`: panel usulan pencairan dengan pola yang sama seperti panel karyawan keluar, memakai `pencairanCuti` di `lib/payroll-api.ts`.
- `Saldo.tsx`: riwayat menampilkan `CUTI_BULANAN` dengan bahasa yang mudah dibaca.
- Pengajuan kru: kalau saldo cuti kosong selama probation, pesannya menjelaskan kapan cuti mulai bertambah.
- Perbarui `docs/arsitektur-hris.html` dan tandai F11 di `docs/temuan-fitur-hris.md`.

Periksa di browser dengan API lokal dan data palsu: 390px dan 1366px, terang dan gelap.

### Tahap 4: rilis

1. Merge dan deploy API lewat `tools/deploy-ssh.sh`, dev lalu produksi. Tidak ada migrasi.
2. Merge dan deploy web.
3. Setelan tetap mati setelah deploy, jadi tidak ada data yang berubah.

Menyalakan setelan adalah langkah HR, bukan bagian dari deploy:

1. HR mengisi saldo awal lewat impor di layar Saldo. Coba dulu dengan pratinjau.
2. HR membereskan data karyawan yang masih janggal.
3. HR menyalakan Jatah cuti dan mengisi bulan mulai.

## Di luar rencana ini

- Setengah hari dan cuti wajib berturut.
- Jatah berbeda per orang. HR tetap bisa memakai penyesuaian manual di layar Saldo.
- Mengubah status Probation menjadi Kontrak secara otomatis.

## Kapan harus berhenti dan bertanya

- `earn()` atau `gunakan()` ternyata tidak idempoten seperti yang tertulis di sini.
- Ada setelan `jatahCuti` di produksi yang bukan 12. Hanya baca, jangan diubah.
- Penulisan apa pun ke data dev atau produksi selain deploy. Tes hanya memakai database lokal.
