# Fase C1 — console HR (Nuxt) + antrean absen

Branch: `feat/c1-console` dari `main` (setelah merge M1).

## File dibuat

- `apps/console`: `package.json` (Nuxt 3 + Nuxt UI, xlsx), `nuxt.config.ts`
  (ssr:false, nitro preset static, host `hris.laksamanamuda.id`, lang id),
  `tsconfig.json`, `.env.example`, `app.vue`.
- `layouts/default.vue` (menu per Akses/Lingkup: HR vs Kepala Divisi).
- `composables/useApi.ts`, `composables/useAuth.ts` (token localStorage),
  `plugins/api.ts`, `middleware/auth.ts`.
- Halaman: `pages/login.vue` (nama+PIN), `pages/index.vue` (→ antrean),
  `pages/antrean.vue` (filter alasan/divisi/tanggal, detail, putusan
  VALID/DITOLAK+nota, tangani 409 version_conflict), `pages/rekap.vue`
  (per orang per bulan, ekspor Excel via xlsx), `pages/wajah.vue` (lihat+reset),
  `pages/lokasi.vue` (CRUD + placeholder peta), `pages/pengaturan.vue`.
- `apps/console/docs/deploy.md` (FTP via GitHub Actions, pola laksamana-api).

## Tugas backend (catat di PR, JANGAN ubah server)

- Tambah origin console ke CORS: `https://hris.laksamanamuda.id`, `http://localhost:3000`.
- Build: `pnpm --filter console generate` → `.output/public`.
