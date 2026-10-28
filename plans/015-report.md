STATUS: STOPPED
STEPS:
- Step 1 (single responsive list): done. Saldo mounts one branch via matchMedia
  `(min-width: 768px)` hook (`useLayarLebar`); desktop button labels unified to
  `Lihat riwayat`/`Tutup riwayat`. Focused Saldo tests: 11 passed (incl. 2 new
  breakpoint tests asserting single-copy via `findByText`, which throws on
  duplicates; desktop asserts `getByRole('table')`, mobile asserts
  `queryByRole('table')` null).
- Step 2 (lazy xlsx): done. `lib/ekspor-xlsx.ts` is now
  `async` with `await import('xlsx')`; Saldo/Rekap/UangMakan handlers async
  with `eksporSibuk` busy state (disabled button + `Mengekspor…` label).
  Export tests updated to `waitFor` (intent unchanged). Build report:
  `dist/assets/xlsx-Bv_pSZNU.js` 492.12 kB separate chunk, 0 `SheetJS`
  markers in `index-ChFST3TL.js` (1,695.20 kB). Route-level lazy SKIPPED per
  plan: precache 17 entries / 2536.55 KiB total is under the 3 MB cap, so no
  route split is needed.
- Step 3 (cap history): done. `BATAS_RIWAYAT = 200`, newest-first sort,
  `Menampilkan 200 terbaru dari N mutasi.` label in both render spots only
  when truncated; export builds from the same capped set (choice noted in
  code comment; server paging stays with spike 021). New test with 250
  mutasi asserts the label + 200-row export + newest-first order
  (first row `2026-09-07`). Full focused files: 15 passed.
- Full verification: `vitest run` -> 392 passed, 1 FAILED (pre-existing,
  unrelated — see below); `tsc --noEmit` exit 0; `eslint --max-warnings 0`
  exit 0; `vite build` exit 0.
STOPPED BECAUSE: Done-criteria "full suite 0 failed" not met by a
pre-existing failure outside this plan's scope:
`src/halaman/Pengajuan.test.tsx > form ubah shift ...` expects hardcoded
`tanggal_kerja: '2026-10-26'` but the 14-day picker anchors at today
(received `'2026-10-28'`). Evidence it is not mine: my diff touches only
`Saldo/Rekap/UangMakan/ekspor-xlsx` + their tests; `grep` shows no
`Pengajuan*` file imports any of them; the same failure reproduces with my
changes stashed. No STOP-condition branch (matchMedia/a11y) triggered —
the hook works in jsdom (mobile default) and under a `matches:true` stub.
FILES CHANGED:
- apps/web/src/halaman/kelola/Saldo.tsx (single responsive list; async
  export + busy state; 200-newest cap + label)
- apps/web/src/halaman/kelola/Saldo.test.tsx (single-match selectors;
  2 breakpoint tests; async export waits; 250-mutasi cap test)
- apps/web/src/halaman/kelola/Rekap.tsx (async export + busy state)
- apps/web/src/halaman/kelola/Rekap.test.tsx (async export wait)
- apps/web/src/halaman/kelola/UangMakan.tsx (async export + busy state)
- apps/web/src/lib/ekspor-xlsx.ts (dynamic `import('xlsx')`, now async)
Commits on `advisor/015-render-weight`: f994f1a, 5a6cb06, 297337f.
NOTES:
- R-03: jsdom-only — no real-browser tooling in this environment, so 390px /
  1366px light/dark could NOT be verified in a browser. No new colors/tokens
  added (reused text-steel/text-ink/cardVariants); the swap only alternates
  between the two previously shipped layouts at the same 768px breakpoint.
- R-31 (one-line reasons): md breakpoint reused so visible layout per width
  is unchanged; unified button label gives one accessible name per state;
  busy label reuses the existing `Menyimpan…` idiom.
- R-35 click-through evidence (jsdom): breakpoint tests prove one copy per
  row on both layouts; cap test proves label + 200-row export. No
  real-browser click-through performed — stated explicitly.
- Residual duplication (kept, pre-existing): on mobile an expanded person's
  mutation text renders twice (inline card detail + shared `Riwayat mutasi`
  section). Removing either changes mobile UX; out of scope, noted for reviewer.
- Mishap recovered: a `git stash pop` accidentally popped a pre-existing
  older stash (`pra-pull 2026-10-17`, not mine) causing a pnpm-lock.yaml
  conflict; resolved with `git reset --hard HEAD` (commits intact, tree
  clean, old stash entry left untouched). No baseline (pre-change) build was
  captured; shell-shrink claim rests on the chunk report (separate 492 KB
  xlsx chunk + 0 SheetJS markers in index chunk).
