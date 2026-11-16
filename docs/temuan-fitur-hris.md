# Temuan fitur HRIS: dibandingkan dengan Talenta dan HRIS lain

Dibuat 5 November 2026. Pembanding: Talenta, Gadjian, CATAPA, LinovHR, GreatDay HR.

## Rekrutmen Fase 1–2 (9 Nov 2026)

**Live di produksi:** API <code>a0de830</code> dan web <code>d33c67f</code>; migrasi <code>2026_11_09_120000</code> sudah berjalan di produksi dan dev. Permintaan tenaga dan persetujuan yang dapat diatur; lowongan draf dan terbit; pencatatan Lamaran, tahap seleksi, Arsip Kandidat, pengaturan retensi, alasan penolakan dan tag; onboarding. Kepala Divisi hanya melihat pemenuhan kebutuhan. Tugas harian untuk retensi kandidat kini berjalan pukul 01.10 WIB.

**Belum tersedia:** Fase 3 (jadwal wawancara, template WA, penawaran, dan pembuatan karyawan baru dari Lamaran), Fase 4 (website pelamar), dan Fase 5 (AI baca CV). Fase 2 perlu dicoba HR dengan Lamaran sungguhan.

**Pembaruan 10 Nov 2026:** Fase 3 sudah live di produksi sejak 9 Nov 2026. Fase 4 dan 5 ditunda owner. Konteks dan pertanyaan untuk owner tersimpan di `superpowers/plans/rekrutmen-fase-4-bekal.md` dan `superpowers/plans/rekrutmen-fase-5-bekal.md`.

## Cara mengisi

Di setiap fitur, tandai satu pilihan dengan mengganti `[ ]` menjadi `[x]`, lalu tulis komentar di baris **Catatan** (boleh kosong).

- **Butuh**: dikerjakan sebelum HRIS dipakai atau sebelum Talenta dimatikan.
- **Nanti**: berguna, tapi tidak mendesak.
- **Tidak**: tidak dibutuhkan perusahaan kita.

Contoh:

```markdown
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: kasbon dipakai tiap bulan, potong gaji maksimal 3 kali.
```

Setelah selesai, simpan berkasnya dan beri tahu saya. Saya akan menyusun rencana kerja dari pilihan ini, memakai kode seperti `F01` sebagai acuan. Kalau ada kebutuhan yang belum tertulis, tambahkan di bagian paling bawah.

**Batas temuan ini:** sumber kompetitor kebanyakan halaman pemasaran dan bantuan, jadi ketersediaannya bisa tergantung paket. "Tidak disebut" belum tentu berarti tidak ada. Kondisi aplikasi kita dicek dari kode dan dokumen, bukan dengan mencoba tiap layar.

## Yang perlu dicek dulu ke HR

Jawaban ini bisa mengubah banyak pilihan di bawah.

1. Modul Talenta mana yang benar-benar dipakai? Cek menu Finance (Cash Advance, Loan), laporan BPJS, dan bukti potong.
   - Jawaban:
2. Kasbon dan pinjaman dipakai rutin?
   - Jawaban: tidak dibutuhkan (F09).
3. Siapa yang mengurus pelaporan pajak dan BPJS sekarang: HR, Finance, atau konsultan?
   - Jawaban: pajak dan BPJS memang tidak dipakai di Talenta (owner, 5 November 2026). Keduanya dimatikan di mesin payroll lewat Pengaturan payroll, dan bisa dinyalakan lagi.

---

## Prioritas 1: usulan wajib sebelum Talenta dimatikan

### F01. Berkas pajak: 1721-A1, 1721-I, file unggah Coretax
- Di HRIS lain: CATAPA menyediakan semuanya; Gadjian menyebut sinkron Coretax dan Form A1.
- Di aplikasi kita: belum ada.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F02. Perhitungan pajak Desember
- Di HRIS lain: perlu dicek ke Talenta dan konsultan pajak.
- Di aplikasi kita: hanya penanda bulan Desember, belum ada hitungannya.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F03. Laporan BPJS untuk dilaporkan
- Di HRIS lain: CATAPA, Gadjian.
- Di aplikasi kita: iuran sudah terhitung, laporannya belum ada.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F04. Proses karyawan keluar: gaji akhir dan kompensasi cuti
- Di HRIS lain: CATAPA, Talenta.
- Di aplikasi kita: tanggal keluar dan prorata ada, penyelesaian akhirnya belum.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: sudah dibuat: usulan kompensasi sisa cuti ditambahkan HR ke draf; saldo terpotong saat run dikunci.

### F05. Komponen gaji fleksibel: bonus, potongan lain, tunjangan tambahan
- Di HRIS lain: umum di semua.
- Di aplikasi kita: layar hanya punya 4 tunjangan tetap; bonus belum ada.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: sudah dibuat: bonus dan potongan diisi per orang per bulan di Run payroll.

### F06. Perubahan gaji berlaku mulai tanggal tertentu
- Di HRIS lain: Talenta.
- Di aplikasi kita: belum ada.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: sudah dibuat: berlaku mulai tanggal 1 bulan yang dipilih, tidak di tengah bulan.

### F07. Impor data dari Talenta
- Di HRIS lain: kebutuhan saat pindah sistem.
- Di aplikasi kita: saldo punya endpoint impor, struktur gaji belum. Butuh contoh CSV asli.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan: tidak impor dari Talenta; sistem gaji Talenta jarang dipakai, gaji dijalankan dari aplikasi kita (owner, 5 November 2026).

---

## Prioritas 2: usulan untuk pemakaian harian

### F08. Notifikasi dan pengingat persetujuan
- Di HRIS lain: Talenta lewat inbox dan email.
- Di aplikasi kita: hanya kotak "Perlu perhatian" di dalam aplikasi, jadi kepala divisi harus membuka aplikasi untuk tahu ada antrean.
- Pilihan kanal, kalau butuh: [ ] Push di HP  [x] WhatsApp  [ ] Email
- Keputusan: [ ] Butuh  [x] Nanti  [ ] Tidak
- Catatan: akan coba integrasi dengan n8n yang kita punya, tapi belum untuk sekarang

### F09. Kasbon dan pinjaman karyawan
- Di HRIS lain: Talenta (Cash Advance dan Loan), LinovHR, GreatDay.
- Di aplikasi kita: layar "segera hadir".
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F10. Foto struk klaim tersimpan
- Di HRIS lain: Talenta, GreatDay.
- Di aplikasi kita: hanya nama berkas yang tersimpan, HR tidak bisa melihat fotonya.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: Sudah dibuat: foto struk klaim tersimpan dan bisa dilihat HR.

### F11. Aturan cuti lebih lengkap: setengah hari, prorata, sisa terbawa, cuti wajib berturut
- Di HRIS lain: Talenta.
- Di aplikasi kita: jatah rata 12 hari. Coret yang tidak perlu di Catatan.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: Sudah dibuat sebagian: jatah bulanan, sisa terbawa, pencairan sisa cuti; cuti bersama di kalender libur (17 November 2026): staf kantor libur tanpa memotong saldo, kru shift tetap hari kerja biasa tanpa PH. Cuti setengah hari ditunda atas keputusan owner.

### F12. Delegasi persetujuan saat atasan cuti
- Di HRIS lain: Talenta.
- Di aplikasi kita: belum ada.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: Sudah dibuat (17 November 2026): HR menunjuk wakil per divisi dan periode (maksimal 60 hari) di Kelola, Delegasi persetujuan; wakil hanya mendapat antrean persetujuan, bukan data tim; kalau kepala cuti tanpa wakil, HR otomatis memutus tahap kepala dan mendapat pengingat 3 hari sebelumnya.

### F13. Dokumen dan kontrak: arsip dan pengingat habis kontrak
- Di HRIS lain: Talenta.
- Di aplikasi kita: tanggal kontrak ada, arsip dan pengingat belum terlihat.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: Sudah dibuat (16 November 2026): kontrak dicatat per periode (Masa percobaan, PKWT, Karyawan tetap, Magang) dengan berkas PDF, tombol Perpanjang, Angkat tetap, dan Akhiri; pengingat hanya untuk HR 30 dan 14 hari sebelum berakhir, kontrak lewat yang belum diputuskan, data kontrak belum lengkap, dan batas PKWT 5 tahun; arsip dokumen (KTP, KK, NPWP, BPJS, Ijazah, Sertifikat, Lainnya) hanya untuk HR dengan pengingat masa berlaku; kru melihat kontraknya sendiri di Profil. Kontrak yang lewat tidak diakhiri otomatis. Tanggal kontrak sebagian besar karyawan masih kosong dan perlu diisi HR.

### F14. Slip gaji PDF
- Di HRIS lain: Talenta menyebut slip digital.
- Di aplikasi kita: hanya cetak dari browser.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: butuh tapi sepertinya perlu yang lebih rapi, jadi harusnya ini agak banyak thinkingnya. (Sudah dibuat: slip gaji PDF.)

### F15. Lembur dicek ke data absen
- Di HRIS lain: belum saya pastikan.
- Di aplikasi kita: lembur yang disetujui tidak dibandingkan dengan ketukan absen, dan dispensasi tanggal merah masih pernyataan kru sendiri.
- Keputusan: [ ] Butuh  [x] Nanti  [ ] Tidak
- Catatan:

---

## Prioritas 3: usulan bisa menunggu

### F16. Tukar shift antarkru
- Di aplikasi kita: baru ubah shift untuk satu orang.
- Keputusan: [ ] Butuh  [x] Nanti  [ ] Tidak
- Catatan:

### F17. Direktori karyawan untuk kru
- Di HRIS lain: Talenta.
- Di aplikasi kita: belum saya temukan.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: Sudah dibuat: direktori karyawan untuk kru.

### F18. Polling di pengumuman
- Di HRIS lain: Talenta.
- Di aplikasi kita: pengumuman ada, polling belum.
- Keputusan: [ ] Butuh  [x] Nanti  [ ] Tidak
- Catatan:

### F19. Aset kantor
- Di HRIS lain: Gadjian.
- Di aplikasi kita: belum ada.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F20. Dasbor dan laporan yang bisa diatur
- Di HRIS lain: Talenta, Gadjian.
- Di aplikasi kita: beranda dan ekspor per layar.
- Keputusan: [ ] Butuh  [x] Nanti  [ ] Tidak
- Catatan:

### F21. Absen offline
- Di HRIS lain: Talenta.
- Di aplikasi kita: sengaja tidak didukung (keputusan A17).
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F22. Deteksi foto palsu saat absen
- Di HRIS lain: Talenta, GreatDay.
- Di aplikasi kita: sengaja tanpa liveness (keputusan A4). Perlu ditinjau kalau ada kasus titip absen.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

---

## Usulan tidak ditiru sekarang

Ubah pilihannya kalau ternyata perusahaan membutuhkannya.

### F23. Penilaian lanjutan: OKR, 360°, IDP, suksesi, matriks 9-box
- Di HRIS lain: Talenta.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F24. Analisis HR berbasis AI
- Di HRIS lain: Talenta, Gadjian.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: butuh tapi masih lama, akan diperlukan terutama untuk sistem open recruitment

### F25. Integrasi mesin fingerprint dan absen QR
- Di HRIS lain: Talenta, GreatDay. Kita sudah punya wajah dan GPS.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F26. Timesheet dan tugas perusahaan
- Di HRIS lain: Talenta.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F27. Tanda tangan digital
- Di HRIS lain: Talenta lewat Mekari Sign.
- Keputusan: [ ] Butuh  [ ] Nanti  [x] Tidak
- Catatan:

### F28. Portal lamaran publik
- Di HRIS lain: Talenta. Rekrutmen dan screening CV kita sudah ada untuk HR.
- Keputusan: [x] Butuh  [ ] Nanti  [ ] Tidak
- Catatan: kita butuh tapi masih agak lama, dan yg halaman skrg ini masih masih sangat jelek untuk bagian awalnya dan akan melakukan full refactor

---

## Sudah ada di aplikasi kita

Tidak perlu diputuskan. Tulis saja kalau ada yang kurang atau tidak terpakai.

- Absen wajah dan GPS, antrean keputusan, koreksi absen, ubah shift
- Cuti, PH, dan izin dengan alur bertahap, buku saldo, perubahan data pribadi
- Slip, file bank, THR, rapel, lembur, klaim
- KPI, penilaian atasan, rekrutmen dengan screening CV, onboarding, pengumuman
- Pembeda kita: roster dan absen menyatu dengan panel Jadwal Office, uang makan dari kehadiran, People Score, shift berblok, tanpa biaya langganan per karyawan

Catatan:

---

## Kebutuhan lain yang belum tertulis

Tambahkan di sini, satu baris satu kebutuhan.

-

---

## Sumber

- [Mekari Talenta: fitur produk](https://www.mekari.com/produk/talenta/)
- [Talenta: Overview of Talenta Mobile](https://help-center.talenta.co/hc/en-us/articles/11578076026009-Overview-of-Talenta-Mobile) (dari ringkasan hasil pencarian, halamannya menolak dibuka langsung)
- [Talenta: Cash Advance Info Overview](https://help-center.talenta.co/hc/en-us/articles/9355409614361-Cash-Advance-Info-Overview)
- [Talenta: Navigation Menu terbaru](https://help-center.talenta.co/hc/en-us/articles/48565402458393-Get-to-Know-the-Latest-Look-of-the-Mekari-Talenta-Web-Version-Navigation-Menu)
- [Gadjian: daftar fitur](https://gadjian.com/llm-info/id-features.md)
- [Gadjian: harga dan cakupan](https://gadjian.com/en/pricing)
- [CATAPA: modul layanan](https://gdplabs.gitbook.io/catapa/catapa-hris/catapa-services)
- [LinovHR: perangkat lunak HRIS](https://www.linovhr.com/en/hris-software/)
- [LinovHR: modul ESS](https://www.linovhr.com/en/ess-modul/)
- [GreatDay HR: ulasan fitur](https://softwarefinder.com/hr/greatday-hr)
- [GreatDay: aplikasi di App Store](https://apps.apple.com/id/app/id1525103769)
- Audit paritas internal: `docs/audit-paritas-talenta-pengajuan-transaksi.html`
