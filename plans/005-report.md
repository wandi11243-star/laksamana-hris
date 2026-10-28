STATUS: COMPLETE
STEPS:
- Step 1 (loader return type): done — `muatDaftar` now returns `{ baris, totalRoster, gagal, terpotong }`; rejected ids collected into `gagal` (no zero rows); `terpotong` when roster > 100; caller/export use `.baris`. Verify: `tsc --noEmit` exit 0 (also re-run after all edits, exit 0).
- Step 2 (three UI states): done — truncation `Card role=status` notice "Menampilkan 100 dari N orang. Persempit pencarian."; failed-fetch `Card role=alert` banner "Gagal memuat saldo N orang." + "Coba lagi" → `daftarQ.refetch()`; 403 → `Card role=status` "Tidak punya akses daftar orang." with `ditolak` flag, fallback fetch skipped. Footer `Total X orang (dari N roster)` when truncated; export filename `saldo-sebagian-*.xlsx` + `cakupan` row in Keterangan sheet when truncated. Verify: focused suite green (below).
- Step 3 (tests): done — 3 new cases in `Saldo.test.tsx`. Verify: focused `vitest run Saldo.test.tsx saldo-helpers.test.ts` → 2 files, 13 tests, all passed. Full suite → 383 passed, 1 failed in `Pengajuan.test.tsx` (pre-existing: reproduced on clean tree via `git stash`, same single failure without my changes). `eslint` on both touched files → exit 0.
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/halaman/kelola/Saldo.tsx
- apps/web/src/halaman/kelola/Saldo.test.tsx
NOTES:
- No STOP condition hit: `PenggunaResponse` shape matched the excerpt (`{ pengguna: { id, nama, divisi }[] }`); no backend/paging work needed.
- `pnpm install --frozen-lockfile --prefer-offline` was run in the worktree (bins were empty); no source changes from it.
- `ditolak` is detected two ways (data flag + 403-error inspection) because Saldo's roster query shares the `['pengguna']` key with `PilihPengguna`, whose non-catching fetcher can win the shared fetch and surface the 403 as a query error; both paths render the same access-denied state and skip the unscoped fetch. Query key left unchanged to preserve cross-screen roster cache sharing.
- Visual decisions (R-31, existing tokens only): truncation notice reuses the `Card asChild` + `role=status` empty-state pattern; failed-fetch banner reuses `StatusAsync`'s `Card role=alert` + "Coba lagi" retry shape with `text-coral-dark` matching the adjust-dialog error color; footer/export scoping uses plain text + filename/row, no new components or palettes.
- Committed as `2b265ea` on `advisor/005-saldo-overview`; not pushed. `plans/README.md` untouched per instructions.
