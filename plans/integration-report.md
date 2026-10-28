STATUS: COMPLETE
STEPS:
- merge advisor/001-red-test-gate → done (fast-forward 93ac48d, clean)
- merge advisor/002-test-mocks → done (fast-forward b562430, clean)
- merge advisor/003-berubah-token → done (fast-forward cd985f1, clean)
- merge advisor/004-tanggal-wib → done (merge ae41072, clean)
- merge advisor/005-saldo-overview → done (merge 84ae3b1, conflicted 1 file, union)
- merge advisor/006-export-hardening → done (merge ffa8196, conflicted 1 file, union)
- merge advisor/007-inbox-honesty → done (merge 1d58030, clean)
- merge advisor/008-unduh-anchor → done (merge 7cd7767, clean)
- merge advisor/009-divisi-keys → done (merge 863dee3, clean)
- merge advisor/010-dialog-hygiene → done (merge b19098e, conflicted 1 file, union)
- merge advisor/011-shared-helpers → done (merge 6aeb7ae, clean)
- merge advisor/012-query-hygiene → done (merge 8017cbd, conflicted 2 files, union)
- merge advisor/013-table-legacy → done (merge f3efa92, conflicted 1 file, union)
- merge advisor/014-supply-chain → done (merge 3941f1b, clean)
- merge advisor/015-render-weight → done (merge 015f74d, clean)
- merge advisor/016-danger-paths → done (merge d15534b, conflicted 1 file, union)
- merge advisor/017-repo-hygiene → done (merge 970f942, clean)
- merge advisor/018-roster-split → done (merge bbeb162, conflicted 2 files, union)
- verify pnpm install --frozen-lockfile --prefer-offline → done, exit 0 (was needed: node_modules hardlinked but .bin missing)
- verify pnpm --filter web exec vitest run → done, 78 files / 435 tests passed, 0 failed
- verify pnpm --filter web exec tsc --noEmit -p tsconfig.json → done, exit 0
- verify eslint → done, exit 0 via `pnpm --filter web exec eslint src --max-warnings 0` (literal `apps/web/src` pattern finds nothing under --filter web because cwd is already apps/web; same scope, adjusted path)
- verify git status --porcelain → done, empty (clean); git log --oneline main..HEAD lists all 18 merges in order
STOPPED BECAUSE: (n/a — complete)
FILES CHANGED: `git diff --stat main...advisor/integrate` → 76 files, 3480 insertions, 1676 deletions (tail: docs/rencana-unduh-data.md +4, packages/api/package.json +5/-0, packages/api/scripts/gen-api.mjs +44, pnpm-lock.yaml 180 churn from 014)
NOTES:
- Conflicts (7), all resolved by union, no test deleted, no production semantics changed beyond joining both sides:
  - 005 Saldo.test.tsx: HEAD added cell-content export test, 005 added mount options (roster/roster403/saldoGagalUntuk) + 3 overview tests. Kept HEAD mount→incoming superset mount is automatic; kept all 4 new tests.
  - 006 Saldo.test.tsx: HEAD cell-content test + 006 scoped-export tests (Riwayat-u-ayu sheet, filename variants). Kept all three; HEAD test still passes under new export code (checks content, not sheet name).
  - 010 Saldo.test.tsx: HEAD 8 tests + 010 dialog-draft test (+`within` import auto-merged). Kept all; repaired one `});` closer consumed by marker deletion (structural only).
  - 012 Beranda.tsx imports: HEAD `bulanSasaran` from tanggal-wib vs 012 from roster-kelengkapan (identical implementation; roster-kelengkapan re-exports it) + 012 `useToday`. Union: canonical tanggal-wib import + useToday.
  - 012 Rekap.tsx imports: HEAD TodayResponse + 011 eksporXlsx helper vs 012 direct XLSX import + useToday. Body had auto-taken HEAD helper path; union dropped both unused imports (no XLSX/TodayResponse use in body).
  - 013 PengajuanKelola.tsx imports: HEAD legacy tanstack table (from main) vs 013 plain-table rewrite (branch purpose) + HEAD useToday/saringTeks/tutup. Body auto-merged to plain table + all HEAD improvements + 013 `pilih` helper; union kept that, dropped legacy imports and stale TodayResponse.
  - 016 Saldo.test.tsx (2 hunks): 015 had moved 010 dialog test to file end + added 200-mutasi cap test; 016 re-added dialog test mid-file + 2 danger-path tests (overdraft sisa/butuh, daftar-gagal). Mount had auto-unioned all options. Kept dialog test once (end position) + both new tests; total 15 tests.
  - 018 Roster.tsx imports + tail: 018 branched from main, so its split predates useToday/dirty-guard work. Union: slim 018 structure (TabRekap/TabRingkasan/AktivitasTerkini components, AturanRoster extracted) + HEAD behavior. Dropped now-unused KonfirmasiBuang/LembarBawah/Link imports from slim Roster.tsx; removed inline RecentRosterActivity + AturanRoster tail (pure moves, bodies verified identical); upgraded roster/AturanRoster.tsx today-lines to useToday (only behavioral delta vs HEAD inline).
- No test content was edited during resolution; only whole-test keep/drop of duplicates and one structural `});` repair.
- Flakes: none. vitest prints jsdom "Not implemented: Window's scrollTo()" warnings only.
