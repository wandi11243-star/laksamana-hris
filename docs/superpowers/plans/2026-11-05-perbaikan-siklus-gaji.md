# Rencana perbaikan hasil uji satu siklus gaji

**Tujuan:** menutup empat temuan uji siklus gaji Oktober 2026 dan masalah kecil di tampilannya, supaya HR dan Finance bisa memakai payroll untuk bulan gaji sungguhan.

**Pembaca:** agen AI yang tidak punya konteks percakapan sebelumnya. Semua keputusan di bawah sudah disetujui owner, jadi jangan diubah. Kalau kode ternyata tidak cocok dengan rencana ini, ikuti "Kapan harus berhenti".

**Repo:** `laksamana-api` (Laravel 12) dan `laksamana-hris` (React PWA), berdampingan di `/home/dwipapap/Projek/laksamana`. Titik awal: API `main` `5d1f78c`, HRIS `main` `45d6f7f`.

## Aturan kerja

- Baca `AGENTS.md` di root workspace, `laksamana-api/CLAUDE.md`, dan `laksamana-hris/CLAUDE.md` dulu.
- Balas owner dalam Bahasa Indonesia. Teks UI Indonesia, komentar kode Inggris.
- Jangan pernah menulis ke data dev atau produksi. `laksamana-office` hanya dibaca.
- Pesan commit bergaya `feat(payroll): ...` tanpa baris `Co-Authored-By` atau atribusi Claude. Owner yang melakukan merge.
- Satu branch per repo: `fix/payroll-hasil-uji-siklus`. Commit per tugas. Buka PR hanya kalau diminta owner, dengan template skill `pr`.
- Jangan menyalakan CI HRIS atau memasang penangkap error. Owner memutuskan untuk menundanya.
- `.expo/` di HRIS memang tidak di-commit.
- Ikuti aturan antislop di `laksamana-hris/CLAUDE.md` untuk perubahan UI. Mode: during.

## Keputusan yang sudah final

| No | Keputusan |
|---|---|
| K1 | Orang yang tidak aktif sebulan penuh dihitung terhadap pola jadwalnya sendiri, bukan standar 26 hari |
| K2 | Hari libur di jadwal tidak memotong saldo cuti atau PH dan tidak dihitung sebagai hari cuti |
| K3 | HR dan Finance bisa membuka serta mencetak slip siapa pun, tercatat di audit |
| K4 | Finance sungguh ikut memeriksa: hanya Finance yang bisa menyetujui draf atau mengembalikannya ke HR |

Asumsi yang kuambil karena owner belum menyebutnya. Laporkan keempatnya di akhir supaya owner bisa mengoreksi:

- Finance ditunjuk lewat daftar orang di pengaturan HRIS, seperti daftar `hr`, bukan dari akses modul `finance`.
- Orang yang menyusun draf terakhir tidak boleh menyetujuinya.
- Owner tidak bisa melewati Finance. Kalau belum ada Finance, draf tidak bisa disetujui.
- Upah harian kompensasi cuti tetap memakai `hariKerjaSebulan` (26).

## Menjalankan tes

Mesin ini tidak punya PHP. Pakai Docker, dan jalankan dari `laksamana-api`:

```bash
docker run --rm --network host -e DB_HOST=127.0.0.1 -e DB_PORT=3307 -e DB_PASSWORD=root -e DB_LEGACY_PASSWORD=root \
  -v /home/dwipapap/Projek/laksamana:/home/dwipapap/Projek/laksamana -w "$PWD" lm-php84-test php artisan test tests/Feature/Hris
```

- Ganti bagian akhirnya untuk `--testsuite=Unit`, `./vendor/bin/pint --test ...`, atau `php tools/openapi-check.php`. Jangan jalankan seluruh suite.
- **Gagal yang sudah ada sebelum pekerjaan ini:** `B5RekrutmenTest` (ZipArchive) dan `RosterKelengkapanTest` (`tanggal_lewat`). Selain dua ini, semua harus lulus.
- Web, dari `laksamana-hris`: `pnpm -C apps/web exec tsc --noEmit -p .`, `pnpm -C apps/web exec vitest run`, `pnpm -C apps/web build`.
- Setelah `docs/api/openapi.json` berubah: `pnpm gen:api`, lalu `pnpm --filter @laksamana/api gen:api:check`. Jangan mengedit `generated.ts` manual.
- `openapi.json` disisipi secara tekstual. Jangan memformat ulang seluruh berkas.

## Tugas 0: titik awal

1. Di `laksamana-api`, pindah ke branch `test/payroll-satu-siklus`. Tiga berkas ini belum di-commit dan harus ada: `tests/Support/SkenarioSiklusGaji.php`, `tests/Feature/Hris/PayrollSatuSiklusTest.php`, `tools/seed-siklus-gaji.php`. Kalau tidak ada, berhenti dan laporkan.
2. Buat `fix/payroll-hasil-uji-siklus` dari branch itu, lalu commit ketiga berkas sebagai `test(payroll): uji satu siklus gaji dengan karyawan palsu`.
3. Buat branch bernama sama di `laksamana-hris` dari `main`.
4. Jalankan `tests/Feature/Hris/PayrollSatuSiklusTest.php`. Hasil awal yang benar: 4 lulus, 2 gagal (`leave running across a day off` dan `leaving one day before month end`). Dua yang gagal itu temuan K1 dan K2.

## Tugas 1: prorata masuk atau keluar di tengah bulan (K1)

**Masalah:** kru berjadwal 22 hari yang keluar pada hari kerja terakhirnya, 30 Oktober, mendapat pokok Rp2.284.615 dari Rp2.700.000.

**Perubahan di `HrisPayrollRunService::kehadiranEfektif`:** saat `$bagian < 1` dan ada jadwal, ganti pembagi otomatis:

```php
// lama, cabang $bagian < 1.0 di dalam ternary $hariKerjaAuto
max($standar, (int) $auto['hari_kerja'])
// baru: the person's own pattern stretched to the whole month
(int) $auto['hari_kerja'] / $bagian
```

- `$bagian` adalah `hari_aktif / hari_bulan`, jadi yang hadir di semua jadwalnya dibayar sebesar bagian itu.
- Jangan membulatkan di server.
- Tanpa jadwal (`$auto === null`), perilaku tetap: `round($standar * $bagian)` dibayar dari `$standar`.
- Isian manual HR tetap menang.

**Angka harapan.** Perbarui `SkenarioSiklusGaji::HARAPAN`:

| Orang | pokok | thp |
|---|---|---|
| Dedi | 1.341.935 | 1.691.900 |
| Eka | 1.258.065 | 1.883.100 |
| Total semua orang | | 21.795.000 |

Lima orang lainnya tidak berubah. Kompensasi Eka tetap Rp300.000.

**Tes:**
- Ubah tes `leaving one day before month end` di `PayrollSatuSiklusTest.php` menjadi tepat `pokok = 2612903`, yaitu 2.700.000 × 30/31.
- Perbarui `tests/Unit/HrisKehadiranGajiTest.php`: tes "pays a joiner or leaver against the standard working month" dan "never counts fewer scheduled days". Nama tes juga diganti sesuai aturan baru. Tes "scales the standard month when a joiner has no roster yet" harus tetap lulus tanpa diubah.

**Layar dan dokumen:**
- `PayrollRun.tsx`: `hari_kerja` kini bisa berkoma. Tampilkan maksimal 2 desimal di `nilaiServer`. Nilai hanya dikirim kalau HR mengubahnya.
- `PayrollPengaturan.tsx`: ganti keterangan "13 hari dibayar dari 26" menjadi "Dipakai untuk kru tanpa jadwal dan upah harian kompensasi cuti."
- Perbarui `docs/modules/payroll-hris.md`.

## Tugas 2: hari libur tidak memotong cuti (K2)

**Masalah:** cuti Sabtu sampai Senin memotong 3 hari walaupun Minggunya libur. `approve` juga menimpa sel `OFF` menjadi `CUTI`, sehingga rekap menghitung hari kerja 28.

**Batasan penting:** kolom `hari` tetap jumlah hari kalender, karena dipakai oleh perulangan tanggal di `cancel`, `approve`, dan `cellRows`. Jangan mengubah artinya.

**Perubahan API:**
1. Migrasi baru pada `core`: `hris_pengajuan.hari_saldo` (unsigned int, nullable). `null` pada baris lama berarti memakai `hari`. Jangan mengisi ulang baris lama.
2. Metode privat `HrisRequestService::tanggalLibur($uid, $dari, $sampai)`. Sebuah tanggal dianggap libur kalau `HrisAttendanceService::shiftFor` memberi kode `OFF` atau `libur` bernilai benar, atau kalau divisinya berjenis `kantor` dan tanggalnya ada di kalender libur. Tanggal tanpa jadwal **dihitung hari kerja**, karena roster bulan depan sering belum diisi.
3. `create`: hitung `hari_saldo = hari - jumlah libur`, simpan, dan pakai untuk cek saldo. Kalau hasilnya 0, tolak dengan `422 semua_hari_libur`, pesan "Semua tanggal yang dipilih adalah hari libur." Berlaku untuk CUTI dan PH. IZIN tetap melewati cek saldo tapi `hari_saldo` tetap diisi.
4. `approve`: hitung ulang `hari_saldo` karena roster bisa berubah sejak diajukan, simpan, dan pakai untuk `saldo->gunakan`.
5. `cellRows`: lewati tanggal libur sehingga sel `OFF` tetap utuh. Pembatalan memakai `cellRows` yang sama, jadi sel `OFF` juga tidak terhapus. Pastikan ini lewat tes, termasuk saat roster berubah di antara persetujuan dan pembatalan: yang dihapus hanya sel yang isinya masih kode pengajuan itu.
6. `HrisRekapAbsensiService::rekap`: tanggal dengan sel `OFF` atau `libur` dari jadwal berstatus `LIBUR` walaupun ada pengajuan yang mencakupnya, kecuali jenisnya PH, karena PH menulis sel `OFF` sendiri dan harus tetap PH.
7. Jangan menyentuh baris `JADWAL_LAMA` di sekitar `HrisRequestService.php:876`.
8. Sertakan `hari_saldo` di bentuk respons pengajuan dan `openapi.json`.

**Layar:** di `halaman/pengajuan/FormIzinCuti.tsx`, tambahkan kalimat "Hari libur di jadwalmu tidak memotong saldo." Riwayat pengajuan menampilkan `hari_saldo` kalau ada, kalau tidak `hari`.

**Tes baru, lewat alur `create` lalu `decide`:**
- Cuti Sabtu sampai Senin dengan Minggu `OFF`: saldo turun 2, sel Minggu tetap `OFF`, rekap menghitung `cuti = 2`, hari kerja tetap 27.
- Dibatalkan: saldo pulih 2, sel Minggu tetap `OFF`.
- Tanggal tanpa jadwal terpotong saldo.
- Semua tanggal libur ditolak dengan `semua_hari_libur`.
- Pengajuan PH tetap tercatat sebagai PH.
- Tes `leave running across a day off` harus lulus tanpa melonggarkan harapannya.

## Tugas 3: HR dan Finance membuka slip siapa pun (K3)

**Masalah:** akun karyawan ditutup pada tanggal keluar, gaji dibayar tanggal 5 bulan berikutnya, dan slip hanya bisa dibuka pemiliknya.

Kerjakan setelah `isFinance` dari Tugas 4 ada, atau buat dulu metodenya di awal Tugas 3.

**API:** `HrisSlipService::slip`: `user_id` orang lain boleh untuk HR atau Finance. Selain itu tetap `403`. Audit `slip_dibuka` sudah mencatat `user_id`, jadi jangan mencatat nominal. Ubah tes `HR hanya membuka slip milik sendiri` di `PayrollSlipTest.php` mengikuti keputusan ini, dan tambahkan tes bahwa kru biasa tetap ditolak.

**Layar:**
- Rute baru `kelola/payroll/slip/:userId` di `App.tsx`, bulan dari query `?bulan=`.
- Pakai ulang tampilan `SlipGaji`, dengan judul yang menyebut nama karyawan.
- `muatSlip(bulan, userId?)` di `lib/payroll-api.ts`.
- Di `PayrollRun.tsx`, saat terkunci, tiap baris kru punya tautan "Lihat slip".
- Rute kru `/slip/:kruId` tidak berubah.

## Tugas 4: Finance ikut memeriksa (K4)

**Masalah:** `setuju` hanya memeriksa `assertHr`, sehingga HR bisa menyusun sekaligus menyetujui. `FINANCE` di `HrisIzinPolicy` juga diperlakukan sebagai HR, tapi itu **di luar cakupan** tugas ini. Laporkan saja, jangan diubah.

**API:**
1. `HrisSettingsService`: daftar `finance` berisi user id, sama seperti `hr`. Baca dulu cara `hr` divalidasi dan disimpan.
2. `HrisLingkup::isFinance($me)` dan `assertHrAtauFinance($me, $apa)`.
3. Migrasi baru pada `core`, kolom di `hris_payroll_run`: `disusun_oleh_id` (string 64, default kosong) dan `catatan_finance` (string 255, default kosong).
4. `susun`: simpan `disusun_oleh_id` dan kosongkan `catatan_finance`.
5. `setuju`:
   - Hanya `isFinance`. Kalau daftar Finance kosong: `422 finance_belum_ditunjuk`, pesan "Tunjuk Finance dulu di Pengaturan payroll."
   - Orang yang menyusun draf terakhir: `403 penyusun_tidak_boleh_setuju`.
6. Endpoint baru `POST /hris/payroll/run/{bulan}/kembalikan`, body `{catatan}` wajib, hanya Finance:
   - Status jadi `DRAF`, `setuju_finance` jadi false, `catatan_finance` terisi, audit `draf_dikembalikan`.
   - Berlaku untuk draf yang belum disetujui maupun sudah. Ini juga menutup masalah persetujuan yang tidak bisa dibatalkan.
   - Bulan terkunci: `409 run_terkunci`.
7. Akses baca Finance memakai `assertHrAtauFinance`: `baca`, `bankCsv`, `exportXlsx`, `laporan`. Yang tetap khusus HR: `susun`, `rapel`, struktur gaji, perubahan gaji, pengaturan.
8. `kunci` tetap khusus pemilik, tanpa perubahan lain.
9. `HrisMeController`: tambahkan `bolehFinance` ke respons today.
10. `HrisPerhatianService`: Finance melihat "Draf gaji {bulan} menunggu pemeriksaan"; HR melihat "Draf gaji {bulan} dikembalikan Finance" dengan catatannya.
11. Tambahkan rute, `docs/api/hris.md`, `docs/modules/payroll-hris.md`, dan `openapi.json`. Sertakan `catatan_finance` di `bentukRun`.

**Layar:**
- `TataLetakKelola.tsx`: izinkan `bolehKelola || bolehFinance`. Pengguna yang hanya Finance melihat menu Run dan Laporan saja, dan `/kelola` mengarah ke Run. Pastikan tidak ada layar yang memanggil endpoint HR lalu menampilkan error `403`.
- `PenjagaPayroll.tsx`: `bolehPayroll` tetap untuk HR; rute Run, Laporan, dan slip juga menerima `bolehFinance`.
- `PayrollRun.tsx` untuk Finance: tanpa isian kehadiran, bonus, Susun draf, dan Rapel. Yang tampil: seluruh angka, tombol "Setujui draf" dan "Kembalikan ke HR" dengan isian catatan wajib. Pakai komponen `LembarTolak`.
- Untuk HR: tombol Setujui dihapus. Ganti dengan status "Menunggu Finance". Kalau `catatan_finance` terisi, tampilkan sebagai peringatan.
- `PayrollPengaturan.tsx`: bagian "Finance" untuk memilih orang, tersimpan lewat endpoint pengaturan HRIS.

**Tes:**
- Banyak tes lama memanggil `setuju` dengan identitas yang sama dengan `susun`. Buat helper yang memanggil `HrisPayrollRunService::setuju` dengan `hrisMe` seorang pengguna Finance, lalu ganti pemanggilannya. Di `SkenarioSiklusGaji`, tambahkan akun "Finance Uji".
- Tes baru: HR ditolak menyetujui; penyusun yang juga Finance ditolak; daftar Finance kosong; `kembalikan` menggugurkan persetujuan dan membuat kunci ditolak; bulan terkunci ditolak; Finance bisa membaca run dan laporan tapi tidak bisa `susun`, `rapel`, atau menyimpan struktur; kru biasa ditolak di semuanya.
- vitest: Finance tidak melihat Susun draf; HR tidak melihat Setujui; Kembalikan butuh catatan.

## Tugas 5: masalah kecil di tampilan

1. `PayrollRun.tsx` dan `PayrollLaporan.tsx` membuka **bulan lalu**, bukan bulan berjalan, karena gajian tanggal 5 mengerjakan bulan lalu.
2. Tabel slip di `PayrollRun.tsx`: sembunyikan kolom yang semua barisnya 0, kecuali Pokok dan THP. Nilai 0 tampil `Rp0`, jangan pernah `−Rp0`.
3. `SlipGaji.tsx`: hapus "dibulatkan ke rupiah".
4. `bankCsv` dan `exportXlsx`: tambahkan kolom `denda` dan `bpjs_karyawan` sebelum `thp`, supaya kolomnya bisa dijumlahkan menjadi THP. Tambahkan tes bahwa pendapatan dikurangi potongan sama dengan THP sebelum dibulatkan, dengan selisih di bawah Rp100.
5. `PayrollStruktur.tsx`: "Simulasi denda probation" hanya tampil untuk karyawan probation.

## Tugas 6: uji akhir di browser

Siapkan database lokal sekali pakai, dari `laksamana-api`:

```bash
docker exec lm-local-maria mariadb -uroot -proot -e "CREATE DATABASE lakk5493_laksamana_core_siklus CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
# Jalankan ketiganya dengan: docker run --rm --network host -e DB_HOST=127.0.0.1 -e DB_PORT=3307 -e DB_PASSWORD=root
#   -e DB_LEGACY_PASSWORD=root -e DB_DATABASE=lakk5493_laksamana_core_siklus -e DB_ACCOUNT_CONNECTION=core
#   -e DB_JADWAL_CONNECTION=core -e CACHE_STORE=array -v /home/dwipapap/Projek/laksamana:/home/dwipapap/Projek/laksamana -w "$PWD" lm-php84-test
php artisan migrate --database=core --force
php artisan core:import account
php artisan core:import jadwal
php tools/seed-siklus-gaji.php
```

Jalankan API dengan `php -S 127.0.0.1:8010 ../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php` dari folder `public`, memakai variabel yang sama ditambah `APP_ENV=local`, `SESSION_DRIVER=array`, dan `CORS_ALLOWED_ORIGINS=http://localhost:5173`. Jalankan web dengan `VITE_API_BASE_URL=http://127.0.0.1:8010/api/v1 pnpm exec vite --host localhost --port 5173 --strictPort` dari `apps/web`.

**Jebakan yang sudah terjadi:**
- `php artisan serve` mengabaikan variabel Docker dan membaca `.env`. Pakai `php -S`.
- Di mode akun `core`, `namesByIds` gagal dan nama tampil sebagai ID. Ini bukan bug layar. Laporkan sebagai catatan, jangan diperbaiki di sini.
- Di shell ini, `g` adalah alias, `===` memicu galat zsh, dan pola glob yang tidak cocok membatalkan seluruh baris perintah.

Masuk lewat PIN `1234`, lalu jalankan alur ini memakai skill `agent-browser`:

1. **HR Uji:** buka Run (harus langsung Oktober 2026), tambah bonus dan potongan Fani, tambah kompensasi Eka, Susun draf. Tidak boleh ada tombol Setujui.
2. **Finance Uji:** kembalikan dengan catatan.
3. **HR Uji:** catatan terlihat, Susun draf lagi.
4. **Finance Uji:** setujui.
5. **HR Uji (pemilik):** kunci run, unduh file bank, buka slip Eka lewat "Lihat slip".
6. **Fani Uji:** buka slip Oktober.

Periksa dengan tangkapan layar di 1366px dan 390px, terang dan gelap. Layar: Run, Struktur massal, Struktur gaji, Laporan, Pengaturan payroll, Slip, Form cuti. Periksa error di console dan respons `403`.

Setelah selesai, hentikan server dan hapus database `lakk5493_laksamana_core_siklus`.

## Selesai kalau

- [ ] `PayrollSatuSiklusTest` lulus semua dengan total THP Rp21.795.000.
- [ ] Tes HRIS API dan Unit lulus, kecuali `B5RekrutmenTest` dan `RosterKelengkapanTest`. Pint bersih. `openapi-check` cocok.
- [ ] Web: `tsc`, ESLint untuk berkas yang disentuh, vitest, build, dan `gen:api:check` lulus.
- [ ] Alur browser di Tugas 6 selesai tanpa error, dengan tangkapan layar.
- [ ] Empat asumsi di atas dan sisa temuan dilaporkan ke owner.
- [ ] PR API menyebut bahwa dua migrasi modul greenfield ini perlu ditinjau Tim B (`laksamana-api/CLAUDE.md` §6).

## Catatan rilis untuk owner

- Dua migrasi baru `core` wajib dijalankan segera setelah API rilis, karena deploy tidak menjalankannya otomatis.
- Merge API lebih dulu, lalu jalankan migrasi, baru merge HRIS.
- Isi daftar Finance sebelum menyetujui draf pertama. Pengguna Finance juga butuh akses modul `hris`.
- Draf yang sudah ada harus disusun ulang dan disetujui lagi.
- Pengajuan cuti lama yang sudah terpotong hari libur tidak dikoreksi otomatis. HR memakai penyesuaian saldo kalau perlu.
- File bank mendapat dua kolom baru.

## Kapan harus berhenti

Berhenti dan tanya owner, jangan menebak, kalau:

- Angka hasil berbeda dari tabel harapan dan penyebabnya bukan kesalahan tes.
- Perbaikan butuh menulis ke `laksamana-office`, data dev, atau data produksi.
- Tugas 2 butuh mengubah arti kolom `hari`, atau mengubah sel Jadwal milik bulan yang sudah terkunci.
- Daftar `finance` tidak bisa mengikuti pola `hr` di `HrisSettingsService`.

## Di luar cakupan

CI HRIS, penangkap error, F10, F12, F13, F14, F17, rekrutmen, peran `FINANCE` di aturan izin, `namesByIds` di mode `core`, dan aturan probation ke tetap di tengah bulan.
