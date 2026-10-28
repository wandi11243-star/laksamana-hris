STATUS: COMPLETE
STEPS:
- Step 1 (characterization tests, no extraction): done — appended 9 tests to Roster.test.tsx pinning HR ringkasan default, editor cancel/validation/kosongkan, aktivitas sidebar, riwayat empty, rekap empty, PUT-without-catatan, HR-note clearing. Verified 26/26 pass on unmodified Roster.tsx, then committed as d64f008.
- Step 2a (extract AktivitasTerkini): done — RecentRosterActivity moved verbatim to roster/AktivitasTerkini.tsx (fixed one import depth). tsc clean + focused 26/26. Committed as 2059ed3. (One self-caught editing slip deleted an `</aside>}`/`</div>` pair mid-step; restored immediately, diff re-verified before commit.)
- Step 2b (extract TabRekap): done — rekap tab content to roster/TabRekap.tsx (ternary restructured to early returns, identical branches). tsc clean + focused 26/26. Committed as fc9e1cf.
- Step 2c (extract TabRingkasan): done — ringkasan tab (~130 lines) to roster/TabRingkasan.tsx with callback props; removed now-unused imports (icons, Table set, warna helpers). tsc + eslint clean + focused 26/26. Committed as 7d3b4ee.
- Step 2d (extract AturanRoster): done — self-contained section to roster/AturanRoster.tsx; updated imports in Pengaturan.tsx and Roster.test.tsx; dropped unused imports (RosterAturan, CalendarCheck, KonfirmasiBuang, LembarBawah, cardVariants). tsc + eslint clean; Roster.test.tsx + Pengaturan.test.tsx 41/41. Committed as 19cdd14.
- Step 3 (full gate): done — full suite 387 passed / 1 failed (sole failure is the pre-existing Pengajuan stale-date test, byte-identical before any change); `tsc --noEmit` exit 0; `eslint . --max-warnings 0` exit 0; Roster.tsx 1416 -> 1097 lines.
STOPPED BECAUSE: n/a (finished; no STOP condition triggered — characterization tests pinned everything attempted, no move changed behavior).
FILES CHANGED:
- apps/web/src/halaman/kelola/Roster.test.tsx (9 new characterization tests; AturanRoster import repointed)
- apps/web/src/halaman/kelola/Roster.tsx (1416 -> 1097 lines; composition + grid wiring + editor/salin/pola dialogs)
- apps/web/src/halaman/kelola/roster/AktivitasTerkini.tsx (new)
- apps/web/src/halaman/kelola/roster/TabRekap.tsx (new)
- apps/web/src/halaman/kelola/roster/TabRingkasan.tsx (new)
- apps/web/src/halaman/kelola/roster/AturanRoster.tsx (new)
- apps/web/src/halaman/kelola/Pengaturan.tsx (import repoint only)
NOTES:
- No behavior change: every extraction is a verbatim move with renamed identifiers / callback props only; all 26 Roster tests (17 pre-existing + 9 new pins) green before AND after each commit.
- Residual 1097-line Roster.tsx is grid wiring + salin/pola/konfirmasi dialogs sharing one state machine (`salah`, `tahap`, `salinRencana`). Extracting those dialogs would need 10-15-prop interfaces over shared mutable state, i.e. not a pure move — left for a follow-up plan per the STOP-condition spirit.
- Worktree node_modules was incomplete (no vitest binary); ran `pnpm install --frozen-lockfile --prefer-offline` once in the worktree per plan fallback. No push/merge performed; 5 commits on advisor/018-roster-split.
