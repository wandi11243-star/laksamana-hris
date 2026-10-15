# Fase C5/C6 — rekrutmen, tiket, onboarding

Branch: `feat/c5-c6-rekrutmen-tiket` dari `main`.

## File dibuat

- Console `rekrutmen.vue`: permintaan tenaga (Kepala Divisi ajukan; HR setujui
  tahap 1, Owner tahap 2; disetujui → lowongan), daftar lowongan, unggah CV
  massal (PDF/DOCX), papan tahapan BARU → DITERIMA/DITOLAK, hasil AI + alasan
  (skor = saran), hapus permanen.
- Console `tiket.vue`: buat tiket + papan Diminta → Selesai (data via BD service).
- Console `onboarding.vue`: template checklist per divisi + pantau progres.
- Mobile `(app)/tiket.tsx` (kotak tiket: buat + lihat), `(app)/onboarding.tsx`
  (checklist saya + link materi Akademi via deep link), tab Tiket + Adaptasi.
- Menu console: Rekrutmen, Tiket, Onboarding.

## Catatan privasi (UU PDP)

CV: PII diredaksi server sebelum screening; hapus otomatis +12 bulan; hapus
manual tersedia. Kunci AI hanya di `.env` backend, tidak di repo ini.
