# Fase M1 — scaffold + absen (mobile)

Branch: `feat/m1-absensi` dari `main`.

## File dibuat

- Root: `package.json`, `pnpm-workspace.yaml`, `.editorconfig`, `.gitignore`,
  `tsconfig.base.json`, `README.md` (lisensi model wajah, kalibrasi, CORS),
  `.github/workflows/ci.yml`.
- `packages/api`: `package.json`, `tsconfig.json`, `src/client.ts` (fetch Bearer,
  envelope `{data}/{error}`, `ApiError`), `src/errors.ts` (code → pesan Indonesia,
  alasan antrean dimanusiakan), `src/types.ts` (stub HRIS dari `docs/modules/hris.md`;
  backend B1 belum di openapi.json), `src/index.ts`, `scripts/gen-api.mjs`.
- `apps/mobile` (Expo SDK 53, expo-router, dev build): `package.json`, `app.json`
  (izin kamera + lokasi foreground/background, teks Indonesia), `eas.json`
  (development/preview/production, preview `dev-api.laksamanamuda.id`),
  `tsconfig.json`, `babel.config.js`, `.env.example`, `README.md`.
- Layar: `app/_layout.tsx`, `app/index.tsx`, `app/login.tsx` (nama+PIN),
  `app/(app)/_layout.tsx` (tabs), `app/(app)/index.tsx` (beranda shift+status),
  `app/(app)/daftar-wajah.tsx` (consent+kamera+simpan), `app/(app)/absen.tsx`
  (kamera+GPS+kirim), `app/(app)/riwayat.tsx` (bulan ini), `app/(app)/profil.tsx`.
- Lib: `src/lib/api.ts`, `auth.tsx`, `auth-store.ts` (secure-store),
  `query.tsx` (TanStack Query), `face.ts` (MobileFaceNet, cosine),
  `location.ts` (haversine, mock flag), `src/ui/styles.ts`.
- Kalibrasi: `app/dev/kalibrasi.tsx` + `scripts/kalibrasi.mjs`.

## TODO saat dev build jalan

- Bundle `mobilefacenet-v1.tflite`, verifikasi lisensi komersial, catat SHA di README.
- Wiring VisionCamera + fast-tflite, kompres foto + strip EXIF GPS.
- Ukur intra vs inter 5-10 orang, usulkan `wajahAmbang` di PR.
