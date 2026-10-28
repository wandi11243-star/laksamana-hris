STATUS: COMPLETE
STEPS:
- Step 1 (sole consumer) — done. `grep -rn "react-table/legacy" apps/web/src` → only `apps/web/src/halaman/kelola/PengajuanKelola.tsx:7`; `grep -rl "react-table"` → same single file. No STOP triggered.
- Step 2 (rewrite columns) — done. Replaced legacy column defs + `useLegacyTable` + `flexRender` with Rekap-style plain mapped rows (`disaring.map`), static headers (Nama/Jenis/Mulai/Selesai/Status/Aksi), `LencanaStatus` status cell, shared `pilih()` opener reused by card + table buttons. Test file untouched. Focused: `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx` → 1 file, 8/8 passed. `tsc --noEmit` → exit 0.
- Step 3 (full gate) — done. Full suite → 76 files / 399 tests passed, exit 0. `eslint PengajuanKelola.tsx --max-warnings 0` → exit 0. `grep -rn "react-table/legacy" apps/web/src` → no matches (exit 1).
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/halaman/kelola/PengajuanKelola.tsx (26+, 60−; commit 522accf on advisor/013-table-legacy, not pushed)
NOTES:
- Chose plain mapped rows over core column defs: table instance carried no sort/filter/pagination state, and it deletes more code (−60 lines, zero @tanstack imports left in the file).
- Environment: worktree had no node_modules, so ran `pnpm install --frozen-lockfile --prefer-offline` in the worktree (allowed by plan) before testing.
- Flake: the first full-suite run exited 1 without a clear failure summary; two subsequent identical runs passed 399/399 with exit 0. No tests were modified; final state verified green.
