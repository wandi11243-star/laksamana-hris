STATUS: COMPLETE
STEPS:
- Step 1 (export helper): done. Created `apps/web/src/lib/ekspor-xlsx.ts` (`eksporXlsx(namaBerkas, lembar: [nama, baris][])`); rewired `Saldo.tsx`, `Rekap.tsx`, `UangMakan.tsx` (filenames, sheet names/order, legend wording unchanged; row mappers still applied before the helper, sanitizer untouched). Verification: `pnpm --filter web exec tsc --noEmit -p tsconfig.json` → exit 0; `vitest run src/halaman/kelola/Saldo.test.tsx src/halaman/kelola/Rekap.test.tsx` → 2 files, 12 tests passed, filenames/sheet assertions unmodified and passing.
- Step 2 (search helper): done. Created `apps/web/src/lib/saring.ts` (`saringTeks(baris, q, ambil)`, generic over field selector, with comment documenting the rule: paged lists filter server-side e.g. PerubahanProfilKelola `q` param, short client lists use `saringTeks`); `filterSaldo` + inline copies in `PengajuanKelola.tsx` and `Rekap.tsx` delegate to it. Verification: `vitest run src/halaman/kelola/saldo-helpers.test.ts src/halaman/kelola/PengajuanKelola.test.tsx src/halaman/kelola/PerubahanProfilKelola.test.tsx` → 3 files, 18 tests passed.
- Step 3 (full gate): partially green, deviation noted. Full suite: 74/75 files, 389/390 tests passed; single failure is `src/halaman/Pengajuan.test.tsx > form ubah shift ...` (expects hardcoded `tanggal_kerja 2026-10-26`, gets `2026-10-28` — date-sensitive, file untouched by this plan). Confirmed pre-existing by `git stash -u` + rerun on clean base → same 1 failure, then `stash pop` restored work. Lint: `eslint <7 touched files> --max-warnings 0` → exit 0, clean.
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/lib/ekspor-xlsx.ts (new)
- apps/web/src/lib/saring.ts (new)
- apps/web/src/halaman/kelola/Saldo.tsx (ekspor via helper; `xlsx` import removed)
- apps/web/src/halaman/kelola/Rekap.tsx (ekspor + filter via helpers; `xlsx` import removed)
- apps/web/src/halaman/kelola/UangMakan.tsx (ekspor via helper; `xlsx` import removed)
- apps/web/src/halaman/kelola/PengajuanKelola.tsx (filter via `saringTeks`)
- apps/web/src/halaman/kelola/saldo-helpers.ts (`filterSaldo` delegates to `saringTeks`)
NOTES:
- Commit `4b4d825 refactor(kelola): satu jalur ekspor xlsx dan satu idiom saring teks` on branch `advisor/011-shared-helpers`. Not pushed, as instructed.
- Ran `pnpm install --frozen-lockfile --prefer-offline` in the worktree only (`.bin` entries were missing; after install, `tsc`/`vitest`/`eslint` resolved).
- No `plans/README.md` update (per override). No STOP condition triggered: no export-output test failed.
- Reviewer note: full-suite "0 failed" criterion is blocked by the pre-existing date-sensitive `Pengajuan.test.tsx` shift-form failure, unrelated to this plan; suggest a separate fix (relative-date assertion).
