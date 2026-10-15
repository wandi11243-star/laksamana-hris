# Fase C3 — payroll & kinerja

Branch: `feat/c3-payroll-score` dari `main`.

## File dibuat

- Console: `uang-makan.vue` (tarif per divisi/grade, pratinjau → kunci → ekspor
  Excel; kunci ditolak bila antrean belum kosong), `disiplin.vue`
  (pelanggaran/SP + batal), `kpi.vue` (lihat capaian; input realisasi hanya bila
  flag server aktif), `penilaian.vue` (form cepat 4 aspek 1-5 per anggota),
  `skor.vue` (tabel + detail komponen + formula aktif/riwayat + editor bobot HR).
  Menu HR/Kepala Divisi di `layouts/default.vue`.
- Mobile: `(app)/skor.tsx` (kartu skor bulan lalu + detail komponen + KPI divisi),
  tab Skor.
- Payslip (P3) SENGAJA tidak dibangun (rencana di `docs/modules/hris.md` backend).
