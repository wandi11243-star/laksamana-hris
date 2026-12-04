# Deploy HRIS web (langkah manual pemilik)

Workflow `deploy` (`.github/workflows/deploy.yml`, dijalankan manual dari tab
Actions) membangun `dist` lalu mendorong image
`ghcr.io/wandi11243-star/laksamana-hris:dev` (+ `:sha-<commit>`) ke GHCR. Sisa langkah di bawah dikerjakan manusia di Dokploy, DNS, dan server API.

## 1. Dokploy: aplikasi dari Docker image

1. Dokploy → New Application → tipe **Docker Image**.
2. Image: `ghcr.io/wandi11243-star/laksamana-hris:dev`.
3. Registry GHCR: username GitHub + password PAT classic dengan scope
   `read:packages` (perlu bila package GHCR privat; publik tidak perlu).

## 2. Domain + HTTPS

1. Domains → tambah `hris.laksamanamuda.id` → aktifkan HTTPS Let's Encrypt.
2. DNS: A record `hris` → IP VPS Dokploy. Tunggu propagasi sebelum tes.

## 3. Webhook redeploy

1. Dokploy → aplikasi → Webhooks → salin URL redeploy.
2. GitHub → repo `laksamana-hris` → Settings → Secrets → Actions →
   tambah secret `DOKPLOY_WEBHOOK_URL` berisi URL itu.
3. Workflow `deploy` memanggil URL ini setelah image terkirim. Tanpa secret
   ini, atau bila Dokploy tidak bisa dihubungi dari GitHub, run gagal dengan
   pesan "redeploy manual di Dokploy" (image tetap sudah di GHCR).

## 4. CORS di server API

Tambah `https://hris.laksamanamuda.id` ke `CORS_ALLOWED_ORIGINS` di
`.env` server API (dev dan prod), lalu restart antrean PHP bila perlu.
Tanpa ini peramban memblokir semua panggilan `/api/v1`.

## 5. Variabel API per lingkungan

- Repo variable `WEB_API_BASE_URL` (Settings → Variables → Actions):
  kosong = default `https://dev-api.laksamanamuda.id/api/v1`.
- Untuk produksi nanti: isi origin API produksi lalu build ulang
  (atau Gerbang Manusia: putuskan daftar origin yang diizinkan CSP
  `connect-src` di `apps/web/nginx.conf`).
