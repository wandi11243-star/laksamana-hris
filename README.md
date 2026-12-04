# laksamana-hris

Frontend HRIS Laksamana Muda, pengganti Talenta (langganan berakhir **Maret 2027**).
Satu PWA React: layar kru (HP) + area Kelola (HR, desktop).
Bahasa UI: **Indonesia**. Komentar kode: English.

Keputusan terkunci: brief 16 Okt 2026; backend: `laksamana-api` ADR-0010.

## Struktur

```
apps/web       PWA React (Vite): kru + Kelola + /dev/kalibrasi (HR)
  src/halaman      Masuk, Beranda, Absen, DaftarWajah, Riwayat, Jadwal, Kalender,
                   Pengajuan, Skor, Tiket, Profil, Onboarding, Kalibrasi
  src/halaman/kelola  Dasbor, Antrean, Pengajuan, Tiket, Pengaturan, Wajah,
                      Lokasi, Disiplin, Kalender, KPI, Onboarding, Penilaian,
                      Rekap, Rekrutmen, Saldo, Skor, Uang makan
  src/lib/wajah    Pipeline on-device YuNet + SFace int8 (onnxruntime-web)
  public/models    Model ONNX (YuNet MIT, SFace Apache-2.0, lihat bawah)
apps/wajah     Layanan sidik wajah (YuNet + SFace via onnxruntime-node,
               kontrak: apps/wajah/README.md): POST /face/v1/sidik
packages/api   Klien fetch + tipe TS (generate dari laksamana-api/docs/api/openapi.json)
packages/wajah Pipeline wajah bersama (dipakai web + layanan)
```

## Perintah

```bash
pnpm install --frozen-lockfile
pnpm gen:api        # regenerate tipe packages/api dari openapi.json backend
pnpm typecheck      # tsc semua workspace
pnpm lint           # eslint --max-warnings 0
pnpm test           # vitest semua workspace
pnpm --filter web dev      # dev server (menyalin wasm ORT dulu)
pnpm --filter web build    # build produksi (VITE_API_BASE_URL baked)
pnpm --filter web preview  # pratinjau dist
```

Build membaca `VITE_API_BASE_URL` (default `https://dev-api.laksamanamuda.id/api/v1`).

## Dokumen & layanan terkait

- Indeks rencana: `plans/README.md`; audit paritas Talenta→HRIS (hanya-baca,
  terlacak): `docs/audit-paritas-talenta-pengajuan-transaksi.html`.
- Layanan sidik wajah `apps/wajah` (kontrak: `apps/wajah/README.md`):
  produksi di `/face/v1` lewat Traefik; lokal via proxy Vite ke
  `127.0.0.1:8080` (lihat `apps/web/vite.config.ts`).
- `VITE_API_BASE_URL` dan `VITE_FACE_BASE_URL` dibaca saat **build**
  (baked ke dist) — ganti nilainya = build ulang. Contoh env:
  `.env.example` (jangan commit secret asli).

## Deploy

Merge ke `main` hanya menjalankan workflow `ci` (typecheck, lint, test,
build), **tidak** men-deploy. Deploy dijalankan manual: GitHub → Actions →
**deploy** → Run workflow → pilih `semua` / `web` / `wajah`.
`.github/workflows/deploy.yml` menolak commit yang `ci`-nya belum lulus, lalu
build → image `ghcr.io/wandi11243-star/laksamana-hris:dev` (+ `-wajah`, +
`:sha-<commit>`) → webhook Dokploy (`DOKPLOY_WEBHOOK_URL`,
`DOKPLOY_WAJAH_WEBHOOK_URL`) → cek situs sudah memuat build itu. Langkah
manual (domain, DNS, CORS, registry): `apps/web/DEPLOY.md`.

## Model wajah

| Berkas | Sumber | Lisensi |
|---|---|---|
| `apps/web/public/models/face_detection_yunet_2026may.onnx` | opencv_zoo, via riwayat git | MIT |
| `apps/web/public/models/face_recognition_sface_2021dec_int8.onnx` | opencv_zoo (LFS GitHub) | Apache-2.0 |

sha256 + alasan pemilihan varian `int8` (bukan `int8bq`): `apps/web/README.md`.
Fixture test wajah (bukan foto karyawan): potret domain-publik + satu CC BY-SA,
dirinci di `apps/web/README.md`.
