STATUS: COMPLETE
STEPS:
- Step 1 (factory test-galat.ts): done — created `apps/web/src/lib/test-galat.ts` (`galat(code, message?, status?)` via real `ApiError` constructor); `pnpm --filter web exec tsc --noEmit -p tsconfig.json` → exit 0, no output.
- Step 2 (roll out + coded assertions): done — replaced code-less `ApiError` mocks in all 12 affected files with async `vi.mock` spreading the real module (`...asli`, real `ApiError`, existing `sesiMati: () => false` stubs kept); converted 2 `Object.assign` workarounds to `galat()`; added 10 new coded-error tests. Focused: `vitest run` PengajuanKelola+Saldo → 8 passed; other 11 touched files → 11 files, 61 tests passed.
- Step 3 (export content): done — Saldo test asserts `sheet_to_json` ringkasan `{user_id:'u-ayu', ph_saldo:2}` + riwayat `{tanggal:'2026-10-01', delta:1}`; Rekap asserts `{nama:'Ayu', hadir:1, alfa:1}` + harian `{'2026-10-01':'H','2026-10-02':'·'}`. `vitest run` Saldo+Rekap → 9 passed. (Two fixes during dev: wait for `JADWAL_LAMA` mutasi rows instead of hangus badge; 2026-10-02 defaults to AKAN_DATANG `·`.)
- Step 4 (strip session): done — new `apps/web/src/komponen/StripSaldo.test.tsx` on the real fetch stack: 401/`unauthenticated` shows 'Sesi berakhir. Masuk lagi.' in the strip, and Beranda-under-`Penjaga` navigates to /masuk. `vitest run` StripSaldo → 2 passed. Full suite → 76 files, 393 tests, all passed. `tsc --noEmit` → exit 0. `eslint` on all 16 touched files `--max-warnings 0` → exit 0, no output. Done criterion `grep -rn "code = ''" apps/web/src` → no matches.
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/lib/test-galat.ts (new)
- apps/web/src/komponen/StripSaldo.test.tsx (new)
- apps/web/src/halaman/kelola/PengajuanKelola.test.tsx
- apps/web/src/halaman/kelola/RiwayatRoster.test.tsx
- apps/web/src/halaman/kelola/PerubahanProfilKelola.test.tsx
- apps/web/src/halaman/kelola/KoreksiAbsenKelola.test.tsx
- apps/web/src/halaman/kelola/KotakKeputusan.test.tsx
- apps/web/src/halaman/kelola/organisasi/GantiAtasan.test.tsx
- apps/web/src/komponen/PutuskanUbahShift.test.tsx
- apps/web/src/komponen/PutuskanKoreksi.test.tsx
- apps/web/src/halaman/RosterTim.test.tsx
- apps/web/src/halaman/Profil.test.tsx
- apps/web/src/halaman/Persetujuan.test.tsx
- apps/web/src/halaman/Pengajuan.test.tsx
- apps/web/src/halaman/kelola/Saldo.test.tsx
- apps/web/src/halaman/kelola/Rekap.test.tsx
NOTES:
- Drift (handled, not a STOP): plan lists 7 mocks but grep found 12 files with `code = ''` (extra: PutuskanUbahShift, PutuskanKoreksi, RosterTim, Profil, Persetujuan). Fixed all 12 since the done criterion requires zero matches. No production files modified.
- Drift: plan cites `Shift.test.tsx:162` as the code-with-code example, but that file builds fetch `Response` errors, not `ApiError`; mirrored the real-constructor shape in `galat()` instead. Persetujuan.test.tsx already called `new ApiError(403, …)` but against the mock class (code lost); it is now genuinely coded.
- Mock design: async `vi.mock(path, async (impor) => ({...await impor(), klien: {...}, sesiMati…}))` so components' `instanceof ApiError` (imported from mocked `lib/api`) matches the real class `galat()` builds (`lib/api` re-exports `ApiError` from `@laksamana/api`). `sesiMati: () => false` stubs kept where they existed; files without one now use the real `sesiMati` via spread.
- `node_modules` were absent in the worktree (not hardlinked); ran `pnpm install --frozen-lockfile --prefer-offline` inside the worktree only, per plan fallback.
- Commit `b562430` on branch `advisor/002-test-mocks` (stacked on advisor/001); did not push; did not touch `plans/README.md` per override.
