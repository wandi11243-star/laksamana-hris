STATUS: COMPLETE
STEPS:
- Step 1 (new module apps/web/src/lib/tanggal-wib.ts): done. tsc --noEmit exit 0 after creation (rerun post-migration: exit 0).
- Step 2 (migrate saldo-helpers.ts, kontrak.ts, roster-kelengkapan.ts, Beranda.tsx): done. Focused vitest run after migration: 2 files, 9/9 passed. (Fixed one self-inflicted wrong relative import in kontrak.ts: ../../lib -> ../../../lib; caught by vitest, Karyawan/Profil suites pass after fix.)
- Step 3 (WIB midnight-boundary tests in both test files): done. Focused: 2 files, 11/11 passed; same 11/11 under TZ=UTC. Full suite: 74/75 files, 380 passed / 1 failed — the single failure (Pengajuan.test.tsx ubah-shift) also fails on the clean tree at 9d59e3d, so pre-existing and unrelated. tsc exit 0; eslint --max-warnings 0 on all 7 touched files exit 0. Done-criteria grep for "T00:00:00')" in saldo-helpers.ts: empty.
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/lib/tanggal-wib.ts (new: hariIniWib, selisihHariWib, bulanSasaran)
- apps/web/src/halaman/kelola/saldo-helpers.ts (deleted local selisihHari/hariIni, imports from module)
- apps/web/src/halaman/kelola/karyawan/kontrak.ts (hariIniWib/sisaHari now thin wrappers over module; teksSisa unchanged; all importer names kept)
- apps/web/src/halaman/kelola/roster-kelengkapan.ts (bulanSasaran now re-exported from module)
- apps/web/src/halaman/kelola/Beranda.tsx (bulanSasaran import moved to module; tanggalHariIni display left untouched — already WIB-anchored, display copy out of scope)
- apps/web/src/halaman/kelola/saldo-helpers.test.ts (+ WIB midnight-boundary case)
- apps/web/src/halaman/kelola/roster-kelengkapan.test.ts (+ WIB midnight-boundary case)
NOTES:
- No STOP condition hit; no scope widening. All four in-scope call sites needed only date math.
- Out-of-scope duplicate found, left untouched: apps/web/src/halaman/kelola/organisasi/GantiAtasan.tsx:21 has its own local hariIniWib() with identical WIB semantics, and Roster.tsx:132 falls back to new Date().toISOString().slice(0,10) (UTC, not WIB) when today is unavailable. Recommend a follow-up plan to route both through lib/tanggal-wib.
- Ran `pnpm install --frozen-lockfile --prefer-offline` in the worktree once (binaries were unlinked; tsc/vitest/eslint not found before it). No other env deviation.
- One editing slip (deleted a newline in saldo-helpers.test.ts) was spotted on re-read and repaired before testing; final diff verified via test runs, tsc, eslint.
- Full suite is NOT 0-failed: 1 pre-existing failure in src/halaman/Pengajuan.test.tsx ("form ubah shift..."), reproduced on clean 9d59e3d via git stash. Everything touched by this plan is green.
- Committed as df31d8e on advisor/004-tanggal-wib, not pushed, per plan.
