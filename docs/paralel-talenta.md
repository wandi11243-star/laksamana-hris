# Checklist paralel Talenta + batas parser CSV

Verifikasi paralel: THP run HRIS yang terkunci dibandingkan per orang dengan
ekspor CSV Talenta (`bandingCsv` di `apps/web/src/lib/payroll/paralel-check.ts`).
Lolos bila **selisih < Rp 100/orang** (debu pembulatan saja, bukan beda rumus).
Perbandingan dua arah: baris Talenta tanpa pasangan run GAGAL (`tanpa-run`),
kru run yang hilang dari CSV GAGAL eksplisit (`tanpa-talenta`) — CSV yang
kependekan tidak pernah terbaca "semua cocok".

## Format CSV yang didukung

1. **Delimiter koma (`,`) saja.** Berkas Excel-ID bertitik-koma (`;`) WAJIB
   disimpan ulang sebagai CSV koma dulu — baris bertitik-koma dilewati
   (bukan dibaca 0), sehingga kru-nya muncul sebagai `tanpa-talenta`.
2. **Dua kolom: nama, thp.** Kolom tambahan diabaikan. Header opsional:
   baris pertama dilewati hanya bila memuat kata "nama" (mis. `nama,thp`);
   header Inggris (`Employee Name,Net Pay`) harus dihapus manual.
3. **Rupiah bulat, tanpa desimal.** Pemisah ribuan titik (`3.000.000`)
   boleh; koma desimal (`3.000.000,50`) TIDAK — koma akan menempel ke integer.
   Bulatkan ke rupiah di ekspor sebelum banding.
4. **Nama dicocokkan ternormalisasi** (huruf kecil, spasi tunggal). Nama yang
   sama persis di dua divisi tetap satu baris — samakan dulu dengan run.

## Checklist manual manusia (tidak otomatis di ronde ini)

- [ ] 1–2 periode: ekspor CSV Talenta → `bandingCsv` → semua baris lolos (< Rp 100)
- [ ] Selisih ≥ Rp 100/orang → telusur ke rumus, JANGAN ubah logika hitung diam-diam
- [ ] Browser 390px terang: Run, Slip, Lembur, Klaim, Laporan, Struktur, Pengaturan
- [ ] Browser 1366px terang: sama + tabel run tanpa scroll berlebih
- [ ] Mode gelap OS 390px & 1366px: app light-only — pastikan tak ada teks hilang
- [ ] Offline tiap layar: banner + Coba lagi; tanpa error console
