# laksamana-hris

Frontend HRIS Laksamana Muda, pengganti Talenta (langganan berakhir **Maret 2027**).
Bahasa UI: **Indonesia**. Komentar kode: English.

## Struktur

```
apps/web       (menyusul) satu PWA React: layar kru (HP) + area Kelola (HR, desktop)
packages/api   Klien fetch + tipe TS (generate dari laksamana-api/docs/api/openapi.json)
```

App Expo (`apps/mobile`) dan console Nuxt (`apps/console`) sudah dihapus pada
pivot 2026-10-16 (alasan: distribusi iOS lewat App Store terlalu berat). Kode
lamanya tetap bisa dibaca di riwayat git, commit `68686fc`:

```bash
git show 68686fc:apps/mobile/src/lib/yunet.ts
git ls-tree -r --name-only 68686fc apps/
```

## Perintah

```bash
pnpm install
pnpm gen:api        # regenerate tipe packages/api dari openapi.json backend
pnpm typecheck
pnpm lint
pnpm test
```
