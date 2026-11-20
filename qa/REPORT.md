# Laporan QA HRIS — pass lanjutan

Tanggal: 20 November 2026  
Target: `apps/web` lewat Vite `127.0.0.1:5183`, API mock sintetis loopback `127.0.0.1:4183`.  
Bukti mencakup UI lokal saja. Tidak ada API dev/produksi, data nyata, atau mutasi server yang digunakan.

## Ringkasan

Pass ini memperbaiki fixture yang sebelumnya menjadikan semua `/dw/*` forbidden, lalu menguji alur kalender Kelola DW melalui browser dengan akun `hrisadmin`. Perubahan ini membatalkan klaim report sebelumnya bahwa HR Kelola DW lulus dengan fixture lama: response lama tidak bisa membuktikannya.

Tidak ada bug produk terkonfirmasi pada interaksi yang benar-benar dijalankan di bawah ini. Hasil terbatas: QA ini bukan validasi otorisasi backend, dan beberapa skenario permintaan/mutasi, Finance, roster, serta akses slip asing belum diuji browser.

## Cakupan terverifikasi

| Peran fixture | Skenario browser | Hasil / batas |
|---|---|---|
| Admin modul HRIS (`hrisadmin`) | Buka `/kelola/dw`, muat November, klik Bulan sebelumnya, pilih 31 Oktober | Kalender render Oktober 2026; label hari bergeser ke tanggal terpilih; URL menjadi `?tgl=2026-10-31`; ringkasan menampilkan 1 shift disetujui/hadir dan estimasi Rp50.000; tabel hari menampilkan Sari Pagi, Bar, Barista, 18:00–23:00. Request `/dw/overview?from=2026-10-01&to=2026-10-31` terjawab 200. |
| Admin modul HRIS (`hrisadmin`) | Buka tab Permintaan dan melihat tab Penugasan/Orang DW | Tab tersedia dan jumlah Orang DW menunjukkan 2. Belum mengirim keputusan/penugasan dari UI. |
| DW self-service | Buka `/jadwal-saya` dengan token fixture DW | Jadwal menunjukkan 31 Okt, 1 Nov (Floor), 18 Nov, dan 2 Des. Ini memeriksa self-service, bukan Kalender Kelola DW. |

## Temuan dan koreksi fixture

| Severity | Temuan | Expected / actual | Confidence |
|---|---|---|---|
| QA fixture, bukan bug produk | Report sebelumnya menyebut Kelola DW lulus, tetapi semua `/dw/*` berakhir 403. | Expected: data kalender tersedia. Actual fixture lama: endpoint selalu forbidden sehingga skenario itu tidak mungkin lulus. Fixture kini mengembalikan `/dw/overview` sintetik terfilter rentang dan endpoint mutasi dasar. | Tinggi, direproduksi dengan membaca handler lama dan dikoreksi; verifikasi UI kalender sekarang berhasil. |
| QA fixture, dikoreksi | Hak `hr` dan `superadmin` sebelumnya identik. | Backend membedakan HR settings membership dari admin modul HRIS: `bolehKelola` dan `bolehAturKomponen` hanya admin modul (termasuk superadmin). Fixture sekarang: `hr` lingkup `semua` tanpa dua izin tersebut; `hrisadmin` dan `superadmin` mendapat keduanya. | Tinggi, sesuai `HrisLingkup`, `HrisMeController`, dan kontrak `docs/api/hris.md`. |
| QA fixture, dikoreksi | Status kerja Bima sebelumnya `PKWT`; kontrak UI/API yang ditemukan memakai `PROBATION`, `KONTRAK`, `TETAP`, atau `MAGANG`. | Fixture kini `KONTRAK`. | Tinggi, berdasarkan kontrak implementasi yang dibaca. |
| QA fixture, dikoreksi | Snapshot payroll sebelumnya memiliki gaji pokok Rp4.200.000 dan THP Rp4.680.000 tanpa komponen yang menjelaskan Rp480.000. | Fixture kini mencantumkan tunjangan jabatan Rp480.000 dan bruto Rp4.680.000; THP tetap Rp4.680.000. Ini hanya data tampilan konsisten, bukan validasi kalkulasi payroll. | Tinggi. |
| QA fixture, dikoreksi | Respons skor sebelumnya memakai kunci komponen `hadir`, sementara UI/tipe memakai `kehadiran`. | Fixture kini memakai `kehadiran`. | Tinggi, sesuai `PeopleScore` dan penggunaan di UI. |

## Belum teruji di browser

- Kalender bulanan lintas tahun/bulan berikutnya, deeplink tanggal segar, dan bulan tanpa shift; browser hanya memeriksa prev ke Oktober dan pilihan 31 Oktober.
- Submit keputusan permintaan, penunjukan pekerja, penugasan, serta pembaruan state sesudah mutasi; handler mock dasar sudah ada tetapi respons perubahan belum diuji end-to-end.
- HR biasa (membership settings) vs admin modul HRIS vs superadmin lewat login/logout nyata. UI DW HR memakai akun admin modul; fixture DW HR diberikan khusus untuk skenario ini dan tidak membuktikan akses backend.
- Roster: pembukaan detail dan edit melalui klik aktual, tabel panjang di 390 px dan 1366 px, serta alur buka/tutup/buka ulang preview.
- Finance: laporan tanpa reload setelah respons berubah, logout lalu login akun lain di tab yang sama, dan pemeriksaan token/cache. Catatan lama “perlu reload” belum direproduksi; belum dapat dibedakan antara fixture berubah dan invalidasi/cache atau perpindahan akun.
- Link slip user lain. Ini perlu memisahkan gate UI dari kontrak/tes otorisasi server; keduanya tidak diuji pada pass ini.
- Siklus error/stale pada Kelola DW dan roster. Mode 503/401 yang tercantum di README belum dipakai pada alur ini.

## Batas bukti keamanan

Guard UI hanya diuji dengan token fixture. Mock tidak menerapkan policy backend secara menyeluruh dan respons 200/403 dari mock tidak membuktikan otorisasi API. Kontrak yang dibaca menyatakan HR settings memberi `lingkup=semua`, sementara `/kelola` dan `bolehAturKomponen` dibatasi ke admin modul HRIS/superadmin. Fixture `hrdDw` dibuat untuk memfasilitasi halaman DW dan bukan cerminan otomatis akses produksi.

## Artefak

- Harness: [mock-hris.mjs](mock-hris.mjs)
- Cara jalan dan role fixture: [README.md](README.md)
- Screenshot lama tetap berasal dari pass sebelumnya; tidak dipakai sebagai bukti baru untuk Kelola DW.

## Upaya lanjutan dan blocker browser

Tanggal: 20 November 2026, sesi lanjutan. Pass ini **tidak menyelesaikan lima prioritas UI** karena automation browser yang diwajibkan tidak menghasilkan frame. Isi laporan di atas dipertahankan sebagai bukti pass sebelumnya; tabelnya bukan hasil pass ini.

### Pemeriksaan yang benar-benar dilakukan

| Area | Bukti sesi ini | Status |
|---|---|---|
| Mock dan Vite lokal | Mock start di `127.0.0.1:4183`, Vite start di `127.0.0.1:5183`; status mock menunjukkan `failMode=off`, enam akun sintetis, `writes=0`. | Aktif; tidak ada endpoint non-lokal yang dipakai. |
| Tampilan awal | Snapshot awal tab `tab_8_4388af2f-6c08-497c-b720-d06cdeef53fd` menunjukkan sesi tersimpan `Raka Admin HRIS` (terbawa dari sesi browser sebelumnya), konten beranda, dan error 501 pada `GET /hris/pengumuman`. Tidak ada tindakan login/logout dilakukan. | Bukti awal saja; bukan uji identitas segar. |
| Navigasi Profil | Klik tautan akun menuju `/profil`; halaman terlihat kosong dan console mencatat kegagalan React `<StatusAsync>` serta 501. Log Vite saat penghentian server kemudian menunjukkan `TypeError` pada `data.kontak.email`: fixture profil lama tidak mengikuti `ProfilResponse`. Fixture sekarang mengikuti tipe itu; snapshot tak dapat diambil sesudah perbaikan karena browser berhenti menghasilkan screenshot frames. | Dua cacat fixture ditemukan dan diperbaiki (endpoint GET kosong dan bentuk profil); hasil visual sesudah perbaikan belum dapat dipastikan. Bukan temuan bug produk. |
| Fail-closed mock | Dengan bearer sintetis `qa-hrisadmin`, endpoint tak dikenal menjawab `501 qa_mock_unmapped`; tanpa bearer status 401. | Terverifikasi lewat HTTP loopback, bukan browser. |

### Prioritas wajib

| # | Skenario | Hasil |
|---|---|---|
| 1 | Login HR → logout UI → superadmin pada browser sama; bandingkan Kelola dengan rekrutmen | **Tidak dijalankan.** Sesi tersimpan HRIS admin lama dan browser berhenti menyediakan frame sebelum logout UI. Kontrak sumber/UI mencatat keanggotaan HR settings masuk ke rekrutmen saja, sedangkan `bolehKelola` atau `bolehFinance` membuka Kelola sesuai peran: [TataLetakKelola.tsx](../apps/web/src/komponen/TataLetakKelola.tsx#L224). Ini perilaku bersumber dari kode, bukan hasil browser sesi ini dan bukan klaim policy server. |
| 2 | Finance payroll run → laporan tanpa reload; logout → kru buka tautan lama; logout → Finance kembali; cek nama/konten/query | **Tidak dijalankan.** Catatan “perlu reload” dari pass terdahulu tetap belum dapat direproduksi atau dinyatakan pulih. |
| 3 | Roster: klik sel/detail/editor lalu batal; 390 px dan 1366 px dengan label kontrak panjang | **Tidak dijalankan.** |
| 4 | Mutasi DW lewat UI dengan request contract yang cocok, lalu lihat kalender/list berubah | **Tidak dijalankan di browser.** Mock sebelumnya sudah punya handler umum; sesi ini memastikan handler attendance juga mempertahankan `nota` dan assignment menyimpan `dwId`, sesuai pemanggilan UI di [PekerjaHarian.tsx](../apps/web/src/halaman/kelola/dw/PekerjaHarian.tsx#L130) dan [FormAjukan.tsx](../apps/web/src/halaman/kelola/dw/FormAjukan.tsx#L71). Respons HTTP/browser untuk mutasi tersebut belum dibuktikan. Handler tetap sintetis dan tidak menyimulasikan policy backend menyeluruh. |
| 5 | HR preview PNG buka/tutup/buka ulang; unduh PDF; stale/error route | **Tidak dijalankan.** |
| 6 | Koreksi DW dan pengajuan mandiri kru; deeplink slip asing hanya gate UI | **Tidak dijalankan.** Tidak ada klaim otorisasi backend. |

### Temuan QA dan referensi sumber

| Severity | Jenis | Temuan | Repro / batas |
|---|---|---|---|
| Blocker QA | Infrastruktur browser | `preview_status` awal berhasil, `preview_open` membuat tab sendiri dan snapshot pertama berhasil. Sesudah navigasi `/profil`, snapshot berulang kali gagal dengan `Preview automation snapshot failed: The browser is not producing screenshot frames. For a desktop tab, show or restore the T3 Code window and try again.` Browser alternatif juga tidak tersedia: `cua.getState()` mengembalikan `Browsers: Error: The browser access host is unavailable`. | Menghalangi interaksi autentikasi nyata dan semua bukti respons UI lanjutan. Bukan bug HRIS. Server lokal dihentikan setelah upaya ini; tab milik pass ditutup.
| QA fixture, diperbaiki namun belum terverifikasi visual | Mock | Kunjungan awal memanggil endpoint GET pengumuman/perubahan profil yang belum dipetakan (501). Respons profil lama juga tidak punya `kontak` sehingga `Profil.tsx` melempar `TypeError` saat render. | `qa/mock-hris.mjs` kini memetakan GET pengumuman/options/perubahan profil sebagai daftar kosong dan mengikuti `ProfilResponse` (`packages/api/src/types.ts:1393`). Browser unavailable sebelum bisa memastikan UI pulih. Ini mismatch mock, bukan bug produk. |
| Catatan sumber, belum diuji UI | Kontrak/perilaku produk | `TataLetakKelola` membaca `lingkup`, `bolehKelola`, dan `bolehFinance`; HR tanpa izin modul dialihkan ke rekrutmen, finance dibatasi ke payroll run/laporan/slip. | Source-backed di kode frontend; penegakan server tidak diuji oleh mock atau pass ini. |

Tidak ada artefak screenshot baru karena browser gagal menghasilkan frame. Tidak ada data dev/produksi, endpoint API luar, atau mutasi non-sintetis yang digunakan. Tidak ada aplikasi produk yang diubah. Cakupan lima peran dari pekerjaan lama tetap dirinci oleh pass terdahulu di atas; pass ini **tidak** menggantikan atau mempersempit tabel tersebut menjadi kalender saja.

## Pemulihan browser dan penyelesaian pass mock lokal

Tanggal: 20 November 2026. Browser preview berhasil dipulihkan dengan tab Incognito baru; seluruh API aplikasi tetap menunjuk ke `http://127.0.0.1:4183/api/v1`, dan hanya fixture dalam memori Node yang dipakai.

### Cakupan yang dijalankan di browser

| Peran | Langkah dan hasil yang terlihat |
|---|---|
| HR settings (`hr`) | Login dan logout melalui UI; `/kelola` menampilkan menu Rekrutmen saja. |
| Admin HRIS (`hrisadmin`) | Login UI pada tab yang sama setelah HR keluar; menu Kelola penuh. Di Roster, klik tab Jadwal, buka sel kosong, editor tampil, lalu ditutup tanpa menyimpan. Kalender DW dan penugasan sintetis diuji. |
| Superadmin | Login UI setelah HR; identitas berubah menjadi Raka Admin dan menu Kelola penuh. Perbedaan HR settings vs admin modul sesuai pemisahan izin di kode/kontrak. |
| Finance | Payroll Run → Laporan gaji lewat navigasi UI tanpa reload; periode Oktober dan Bima Bar tampil. Logout lalu Kru membuka URL Payroll lama dan diarahkan ke Beranda. |
| Kru | Akses `/kelola/payroll/slip/crew-02` ditolak di guard UI dan kembali ke Beranda. Mengirim Cuti 25 Nov dari formulir UI menghasilkan POST 201 dan kartu “Pengajuan terkirim”; daftar menampilkan pengajuan baru. |
| Pekerja Harian | Riwayat menampilkan shift dan koreksi tertunda; ajukan koreksi jam masuk 18:02 lewat UI. POST 201 diikuti GET riwayat/koreksi dan entri baru “Menunggu HR” muncul. |

### Skenario lanjutan

- **Roster / tata letak:** setelah perbaikan, tab Roster mempunyai panel bernama dan relasi `aria-controls`; klik tab Jadwal berhasil. Pada 390 px, halaman Karyawan menampilkan label kontrak lewat 20 hari tanpa overflow horizontal (`documentElement.scrollWidth` 375, `innerWidth` 390). Pada desktop 1366 px, klik sel roster membuka editor dan tombol Tutup editor menutupnya. Skenario klik sel/editor pada 390 px belum terverifikasi.
- **Kalender DW:** dari deep link Desember 2026, klik Bulan berikutnya mengubah URL ke Januari 2027 dan judul kalender; tanggal kosong menampilkan 0 shift. Penunjukan Sari Pagi melalui UI mengubah permintaan menjadi Disetujui, isi `1/2`, ringkasan menjadi 3 disetujui, 1 hadir, estimasi Rp145.000, dan kalender menambah shift 26 Nov.
- **Bukti lampiran:** preview PNG dari pengajuan dibuka, ditutup, dan dibuka lagi; gambar sintetis selesai dimuat. Unduh bukti untuk berkas PDF sintetis menghasilkan `surat-pendukung.pdf` (428 byte). Keadaan loading/error gambar belum diuji.
- **Sesi 401:** mode mock 401 saat membuka Roster membersihkan token dan mengarahkan ke `/masuk`. Mode 503 pada `/hris/me/today` mengarahkan rute Kelola ke Beranda; ini fail-closed di UI. Tidak ada klaim atas otorisasi backend.

### Temuan dan koreksi

| Severity | Jenis | Expected / actual / repro | Resolusi |
|---|---|---|---|
| Bug UI aksesibilitas, diperbaiki | Produk | Membuka `/kelola/roster` memunculkan console error React Aria `There is no tab id...`; empat `TabPanel` hidup di `<Tabs>` tanpa `TabList` React Aria karena navigasi tab berada di komponen lain. | Ganti wrapper dengan panel terkontrol, pasangkan tab/panel memakai ID dan `aria-controls`, serta jadikan Aktivitas/Shift tautan navigasi biasa. Test regresi dan browser tidak lagi mencatat error tab yatim. |
| QA fixture, diperbaiki | Mock | Penunjukan DW mengembalikan objek permintaan, padahal UI membaca `{masuk, tertahan}`; layar sempat menampilkan “undefined DW ditugaskan” dan list/kalender tidak berubah. | Mock kini mengembalikan bentuk `assignDw` dan menambah assignment sintetis; alur browser setelah restart menampilkan hitungan dan kalender yang berubah. Kontrak sumber dibaca di API sibling dalam mode read-only. |
| QA fixture, diperbaiki | Mock | Pengajuan Kru berhasil POST 201 tetapi GET daftar kemudian memicu error render karena respons baru tidak lengkap dan dua endpoint daftar terkait berakhir 501. | Mock mengembalikan field `Pengajuan` lengkap dan daftar kosong untuk endpoint terkait; replay browser menampilkan pengajuan terkirim dan baris Cuti dengan benar. |
| Tidak dikonfirmasi sebagai bug | Policy/error handling | Mode 503 pada `/hris/me/today` membuat Kelola kembali ke Beranda; mode 401 menghapus sesi. | Tidak diubah: perilaku ini fail-closed. Mock 503 tidak membuktikan policy/otorisasi backend. |

### Batas pass

Belum diverifikasi: login Finance kembali setelah sesi Kru (sudah diuji perpindahan Finance → Kru dan akses Payroll lama), perubahan laporan Payroll tanpa reload setelah isi API berubah, state preview gagal/loading, editor roster di 390 px, slip asing dengan kredensial Finance, serta keputusan HR terhadap permintaan DW. Mock tidak menguji policy server; tidak ada data atau API dev/produksi yang digunakan.

### Tindak lanjut terfokus: tab keyboard dan panel roster

Tanggal: 20 November 2026. Tindak lanjut hanya mencakup temuan keyboard tab roster dan efek saat panel tidak aktif, bukan pengulangan QA lintas peran.

- Empat tab tampilan (Ringkasan, Jadwal, Rekap, Riwayat) kini memakai roving `tabIndex`: hanya tab terpilih bernilai `0`. Arrow kiri/kanan memilih tab berikut/sebelumnya dengan wrapping, sedangkan Home/End memilih tab pertama/terakhir dan fokus mengikuti pilihan. Aktivitas dan Shift tetap tautan biasa di luar `tablist`.
- Kerangka empat `tabpanel` dan pasangan `id` / `aria-labelledby` / `aria-controls` tetap ada. Isi panel dipasang hanya selama panelnya aktif agar komponen panel nonaktif tidak menjalankan query atau efek. State form lokal panel tetap mengikuti perilaku sebelumnya yang melepas panel saat tidak aktif; state dan query yang dimiliki Roster tetap berada di parent.
- Bukti otomatis: `Roster.test.tsx` memeriksa roving tabindex, ArrowRight, ArrowLeft dengan wrapping, Home, End, fokus, seleksi, dan memastikan query Riwayat belum jalan sebelum panel dibuka lalu berjalan setelah aktivasi. Seluruh 30 tes file tersebut lulus; lint, typecheck, dan build web lulus.
- Uji browser lanjutan tidak dilakukan: `preview_status` mengembalikan `available: false` tanpa tab, sehingga keyboard melalui UI, viewport 390 px, serta state gagal/memuat di mock tidak dapat dikonfirmasi ulang pada pass ini. Tidak ada server QA atau tab browser yang dibuka.
