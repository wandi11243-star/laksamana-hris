# Fase M2/C2 — pengajuan & saldo

Branch: `feat/m2-c2-pengajuan` dari `main`.

## File dibuat

- Mobile: `app/(app)/pengajuan.tsx` (form CUTI/PH/IZIN + daftar status + batal,
  ekspor `SaldoStrip` kartu PH/CUTI + tanggal hangus), `app/(app)/kalender.tsx`
  (kalender libur setahun); tab baru Cuti + Libur di `(app)/_layout.tsx`;
  kartu saldo di Beranda (`(app)/index.tsx`).
- Console: halaman `pengajuan.vue` (inbox 2 tahap Kepala Divisi → HRD, nota wajib
  saat menolak, tangani 409), `kalender.vue` (CRUD + impor JSON/CSV),
  `saldo.vue` (saldo per karyawan + adjust manual beralasan + riwayat mutasi);
  menu Pengajuan/Kalender/Saldo di `layouts/default.vue`.
- Lampiran foto IZIN: TODO dev build (FormData galeri).
