# apps/web — HRIS PWA

Satu PWA React: layar kru (mobile-first) + area Kelola (desktop-first).
Keputusan terkunci: brief 16 Okt 2026; backend: `laksamana-api` ADR-0010.

## Perintah

```bash
pnpm --filter web dev      # dev server
pnpm --filter web build    # build produksi (VITE_API_BASE_URL baked)
pnpm --filter web preview  # pratinjau build
```

Build membaca `VITE_API_BASE_URL` (default `https://dev-api.laksamanamuda.id/api/v1`).

## Struktur `src/`

- `halaman/`: Masuk, Beranda, Penjaga (route guard). Layar kru penuh: PR 5.
- `komponen/`: TataLetakKru (navigasi bawah), TataLetakKelola (sidebar),
  StatusAsync (memuat/kosong/gagal/offline).
- `lib/`: api (Bearer + 401), auth, query, konfig, fitur, pasang, peramban, versi.
- `gaya/token.css`: token desain (emas `#8B6914`, status, terang saja).
