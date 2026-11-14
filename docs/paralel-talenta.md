# Checklist paralel Talenta + batas parser CSV

Verifikasi paralel: THP run HRIS yang terkunci dibandingkan per orang dengan
ekspor CSV Talenta (`bandingCsv` di `apps/web/src/lib/payroll/paralel-check.ts`).
Lolos bila **selisih < Rp 100/orang** (debu pembulatan saja, bukan beda rumus).
Perbandingan dua arah: baris Talenta tanpa pasangan run GAGAL (`tanpa-run`),
kru run yang hilang dari CSV GAGAL eksplisit (`tanpa-talenta`) — CSV yang
kependekan tidak pernah terbaca "semua cocok".

## Menjalankan perbandingan di aplikasi

1. Buka Kelola, Gaji bulanan, pilih bulan yang **sudah terkunci**, lalu tahap
   5 (Bayar dan slip). Bagian **Bandingkan dengan Talenta** muncul di bawahnya;
   bulan yang belum terkunci tidak menampilkannya.
2. Pilih berkas CSV ekspor Talenta. Berkas dibaca dan dibandingkan **di browser
   saja**: tidak ada panggilan jaringan yang membawa isi berkas, dan tidak ada
   yang disimpan.
3. Baca ringkasan (cocok, selisih, ada di Talenta saja, ada di run saja), lalu
   tabel per orang (kartu di HP). Chip menyaring per status. Selisih Rp 100 atau
   lebih disorot sebagai gagal. Pembanding memakai THP per orang dari run
   terkunci (`slip.thp`).
4. Tombol **Unduh hasil CSV** membuat berkas `banding-talenta-<bulan>.csv` di
   browser (kolom `nama,thp_hris,thp_talenta,selisih,status`).

Pesan kesalahan: berkas kosong; berkas titik koma (simpan ulang sebagai CSV
koma); tidak ada baris terbaca. Baris yang nominalnya tak terbaca (mis. judul
kolom Inggris) dilewati dan dihitung di layar. Nama kembar dibaca sebagai satu
orang dan diperingatkan, jadi periksa manual.

## Format CSV yang didukung

1. **Delimiter koma (`,`) saja.** Berkas Excel-ID bertitik-koma (`;`) WAJIB
   disimpan ulang sebagai CSV koma dulu — baris bertitik-koma dilewati
   (bukan dibaca 0), sehingga kru-nya muncul sebagai `tanpa-talenta`.
2. **Dua kolom: nama, thp.** Kolom tambahan diabaikan. Header opsional:
   baris pertama dilewati hanya bila memuat kata "nama" (mis. `nama,thp`);
   baris yang kolom kedua tanpa angka sama sekali (header Inggris
   `Employee Name,Net Pay`) ikut dilewati dan dihitung sebagai "dilewati" di layar.
3. **Rupiah bulat, tanpa desimal.** Pemisah ribuan titik (`3.000.000`)
   boleh; koma desimal (`3.000.000,50`) TIDAK — koma akan menempel ke integer.
   Bulatkan ke rupiah di ekspor sebelum banding.
4. **Nama dicocokkan ternormalisasi** (huruf kecil, spasi tunggal). Nama yang
   sama persis di dua divisi tetap satu baris — samakan dulu dengan run.

## Sumber data

Semua data payroll hanya ada di server (`/hris/...`, kontrak:
`laksamana-api/docs/modules/payroll-hris.md`). Tidak ada lagi mode lokal.
Data lama di `localStorage` perangkat (`hris_payroll_*`, `hris_lembur_v1`,
`hris_klaim_v1`) tidak dibaca dan tidak dipindahkan.

### Sisa yang diketahui

- **Pergantian probation ke tetap di tengah bulan** belum memecah gaji; menunggu
  keputusan owner (`laksamana-api/docs/riset/payroll-probation`).
- **Laporan tanpa rincian komponen**: server hanya membawa total per orang.
- **Persetujuan tak bisa dicabut satu per satu**: HR, Finance, dan Owner masing-masing
  menyetujui; persetujuan ketiga mengunci run otomatis (tidak ada endpoint kunci).
  Semua persetujuan gugur bila draf disusun ulang dengan angka berbeda atau
  dikembalikan ke HR (Finance atau Owner, catatan wajib).
- **Dispensasi tanggal merah**: flag dispensasi kini disimpan di server pada
  pengajuan lembur dan tampil sebagai lencana "Dispensasi tanggal merah" bagi
  penyetuju (Kotak Keputusan dan antrean lembur). Semua baris kalender, nasional
  maupun perusahaan, dianggap tanggal merah.

## Checklist manual manusia (tidak otomatis di ronde ini)

- [ ] 1–2 periode: ekspor CSV Talenta → `bandingCsv` → semua baris lolos (< Rp 100)
- [ ] Selisih ≥ Rp 100/orang → telusur ke rumus, JANGAN ubah logika hitung diam-diam
- [ ] Browser 390px terang: Run, Slip, Lembur, Klaim, Laporan, Struktur, Pengaturan
- [ ] Browser 1366px terang: sama + tabel run tanpa scroll berlebih
- [ ] Mode gelap OS 390px & 1366px: app light-only — pastikan tak ada teks hilang
- [ ] Offline tiap layar: banner + Coba lagi; tanpa error console
