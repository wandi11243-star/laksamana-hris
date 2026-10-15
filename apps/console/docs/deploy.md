# Deploy console (statis, cPanel)

Pola mengikuti `laksamana-api/docs/deploy.md`. **Jangan deploy manual**; rilis
lewat GitHub Actions di bawah.

## Build lokal

```bash
pnpm --filter console generate   # keluaran di apps/console/.output/public
```

## Rilis via FTP (GitHub Actions)

Workflow `.github/workflows/deploy-console.yml` (dibuat saat hosting siap):

1. `pnpm install --frozen-lockfile`
2. `pnpm --filter console generate` dengan `NUXT_PUBLIC_API_BASE=https://api.laksamanamuda.id/api/v1`
3. Upload isi `.output/public` via FTP ke `public_html/hris/` (subdomain `hris.laksamanamuda.id`)

Secrets yang dibutuhkan (milik pemilik, JANGAN commit):

- `FTP_HOST`, `FTP_USER`, `FTP_PASS`

## Prasyarat backend (tugas untuk repo laksamana-api, bukan di sini)

Tambah origin console ke CORS (ADR-0005):

- `https://hris.laksamanamuda.id` (produksi)
- `http://localhost:3000` (dev)
