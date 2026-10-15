# laksamana-hris

Frontend HRIS Laksamana Muda, pengganti Talenta (langganan berakhir **Maret 2027**).
Bahasa UI: **Indonesia**. Komentar kode: English.

## Struktur

```
apps/mobile    Expo SDK 53, expo-router, development build (BUKAN Expo Go)
apps/console   Nuxt 3 + Nuxt UI, SPA statis di hris.laksamanamuda.id
packages/api   Klien fetch + tipe TS (generate dari laksamana-api/docs/api/openapi.json)
```

## Syarat

- Node 20+, pnpm 9 (`corepack enable` bila perlu). Env saat ini belum ada node/pnpm,
  jadi semua file ditulis manual; pemilik tinggal `pnpm install` lalu `pnpm gen:api`.
- Backend: `laksamana-api` modul Hris (`/api/v1/hris/*`, auth Sanctum + `module:hris`).

## Perintah

```bash
pnpm install
pnpm gen:api        # regenerate tipe packages/api dari openapi.json backend
pnpm typecheck
pnpm lint
pnpm test
```

## Konfigurasi API

- Mobile: base URL per profil EAS (`eas.json`): development `http://localhost:8000/api/v1`,
  preview `https://dev-api.laksamanamuda.id/api/v1`, production `https://api.laksamanamuda.id/api/v1`.
- Console: `NUXT_PUBLIC_API_BASE` (lihat `apps/console/.env.example`).

## Lisensi model wajah (PENTING, komersial)

Aplikasi mobile memakai embedding wajah on-device via `react-native-fast-tflite`
dengan model **MobileFaceNet v1** (descriptor 192-dim, cosine distance).

- Model diambil dari rilis komunitas (mis. `deepinsight/insightface` atau konversi
  TFLite publik). **Sebelum produksi, pemilik WAJIB memverifikasi lisensi model
  yang dipakai mengizinkan pemakaian komersial** dan mencatat sumber + hash file
  di `apps/mobile/README.md` bagian "Model wajah".
- Alternatif berlisensi jelas: latih/konversi model sendiri, atau pakai model
  dengan lisensi Apache-2.0/MIT yang terdokumentasi.
- Foto wajah: storage privat server, tidak di-log, akses HR saja (UU PDP).
- Tidak ada liveness (keputusan A4). Pertahanan: face match + cek duplikat + GPS + foto audit.

## Kalibrasi ambang wajah (`wajahAmbang`)

Lihat `apps/mobile/README.md` bagian "Kalibrasi": layar dev + skrip mengukur
jarak intra vs inter pada 5-10 orang, lalu usulkan ambang awal di PR.

## Tugas CORS (backend, JANGAN ubah dari repo ini)

Minta `laksamana-api` menambah origin console ke CORS (ADR-0005):
`https://hris.laksamanamuda.id` (prod) + `http://localhost:3000` (dev).
Catat sebagai tugas di PR, jangan ubah server dari sini.

## Branch per fase

- `feat/m1-absensi` (mobile scaffold + absen)
- `feat/c1-console` (console scaffold + antrean)
- `feat/m2-c2-pengajuan`, `feat/c3-payroll-score`, `feat/m4-push-geofence`, `feat/c5-c6-rekrutmen-tiket`
