# Report 012: One `useToday` hook with shared key + staleTime

STATUS: COMPLETE

## STEPS

- Step 1 (hook + 3 proof call sites) — done. Created `apps/web/src/lib/today.ts` (`KUNCI_TODAY`, `useToday(opsi?)` via `useQueryAman`, `staleTime: 60_000`); extended `useQueryAman` opsi with optional `staleTime` (forwarded to `useQuery`, backward compatible); migrated `TataLetakKelola.tsx`, `kelola/Beranda.tsx`, `Kalibrasi.tsx` (raw `useQuery(['today'])` → `useToday()`, gaining the `sesiMati → keluar()` logout). Verify: `tsc --noEmit` exit 0; `vitest run src/halaman/kelola/Beranda.test.tsx` 6/6 pass.
- Step 2 (rollout + logout test) — done. Migrated remaining 21 call sites (22 literals incl. double in `Roster.tsx` + `KUNCI_TODAY` for the `invalidateQueries` in `Absen.tsx`); added `apps/web/src/lib/today.test.tsx` (3 tests: shared key value, second screen reuses cache with 1 fetch, dead-session 401 `unauthenticated` built through the real client → token removed + `Penjaga` routes to `/masuk`). Verify: full suite 381 passed / 1 failed, and the 1 failure (`Pengajuan.test.tsx` "form ubah shift", expects `tanggal_kerja 2026-10-26` vs actual `2026-10-28`) reproduces on the clean base via `git stash -u` (date-sensitive, pre-existing, untouched files). `today.test.tsx` 3/3 pass.
- Step 3 (post-mutation check) — done. No `refetchInterval` anywhere in `apps/web/src`; no screen needs always-fresh `today`, so no `staleTime: 0` exception (STOP condition not triggered). Surviving refresh paths: `Absen.tsx:294` `invalidateQueries({queryKey: KUNCI_TODAY})` after punch (invalidation bypasses staleTime); all `StatusAsync cobaLagi={() => today.refetch()}` retry paths intact (`refetch()` force-fetches); face-enroll success renders from local state; settings saves never invalidated `today` before either — behavior preserved. Verify: `eslint <all 27 touched files> --max-warnings 0` exit 0.

## STOPPED BECAUSE

n/a (no STOP condition hit; no token-lifetime change needed).

## FILES CHANGED

Committed as `e933102 refactor(web): satu hook useToday untuk cache /hris/me/today` (27 files, +173/−59):
- New: `apps/web/src/lib/today.ts`, `apps/web/src/lib/today.test.tsx`
- Modified: `apps/web/src/lib/query-aman.ts` (opsi `staleTime?`)
- Migrated to `useToday()`: `komponen/TataLetakKelola.tsx`, `halaman/Beranda.tsx`, `halaman/Absen.tsx` (+ `KUNCI_TODAY` invalidation), `halaman/Kalibrasi.tsx`, `halaman/LengkapiWajah.tsx`, `halaman/Persetujuan.tsx`, `halaman/Riwayat.tsx`, `halaman/Siapkan.tsx`, `halaman/pengajuan/FormKoreksi.tsx`, `halaman/kelola/{Beranda,Shift,Rekap,Pengaturan,PengajuanKelola,Organisasi,KalenderKelola,AktivitasRoster,Roster}.tsx`, `halaman/kelola/karyawan/{ProfilKaryawan,DaftarKaryawan}.tsx`, `halaman/kelola/organisasi/{TanggaJabatan,DetailJabatan,DetailDivisi,DaftarDivisi}.tsx`
- Done criteria: `grep -rn "'today'" apps/web/src` shows only `lib/today.ts:8`; no raw `useQuery(['today'])`; `tsc` + `eslint` clean; full suite green except 1 pre-existing date-flaky failure.

## NOTES

- `pnpm --filter web exec tsc` initially failed with "Command tsconfig not found" (`node_modules/.bin` missing in worktree); ran `pnpm install --frozen-lockfile --prefer-offline` per plan fallback, then all tooling worked.
- `KalenderKelola`/`AktivitasRoster` used the narrow `klien.get<{lingkup: string}>` fetcher; migration widens them to `TodayResponse` (superset, `lingkup` reads unaffected).
- Per-screen `enabled` composition untouched: no `today` call site passed `enabled`, so all migrated to bare `useToday()`; downstream `enabled:` expressions on other queries unchanged.
- Full-suite result for reviewer: 75/76 files, 381/382 tests pass; single failure pre-existing on base commit `9d59e3d`.
