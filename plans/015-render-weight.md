# Plan 015: Lighter Kelola rendering (one responsive list, lazy xlsx, capped history)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/Saldo.tsx apps/web/src/halaman/kelola/Rekap.tsx apps/web/src/halaman/kelola/UangMakan.tsx apps/web/src/App.tsx apps/web/vite.config.ts`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/005-saldo-overview.md, plans/006-export-hardening.md (same Saldo export/history code; rebase onto both)
- **Category**: perf
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Every Kelola list row mounts twice (mobile `ul` + desktop `Table`, one CSS-hidden) including buttons and dialog triggers — ~2× DOM nodes and a duplicated a11y tree on every keystroke of the client filter. The full XLSX parser ships in the initial shell to all users including crew who never open Kelola, and the per-person mutation history is fetched unbounded then converted synchronously on the main thread.

## Current state

- Dual render: `Saldo.tsx` mobile list + `Table bingkai="hidden md:block"` (same pattern in `PengajuanKelola.tsx:252-253`, `DaftarKaryawan.tsx:244,283`). Symptom in-test: `Saldo.test.tsx:68` needs `findAllByText('Ayu')` because "Ayu" legitimately appears twice.
- Static imports: `Saldo.tsx:2`, `Rekap.tsx:2`, `UangMakan.tsx:2` each `import * as XLSX from 'xlsx'`; `App.tsx:1-53` statically imports every route with no `lazy`/`Suspense` (only `komponen/Peta.tsx:1-4` uses `lazy`, and it is not a route). Workbox caps precached shell files at 3 MB (`vite.config.ts:56`).
- History: `Saldo.tsx:96-100` fetches the whole mutation list (no paging params); `ekspor` at `:116-133` runs three `json_to_sheet` conversions plus `writeFile` synchronously.
- antislop active: during — R-03 mobile must stay perfect; verify 390px and 1366px light/dark in a real browser (or say so if only jsdom was possible). R-31: one-line reason per visual decision.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/Saldo.test.tsx src/halaman/kelola/Rekap.test.tsx` | all pass (updated selectors) |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Build | `pnpm --filter web build` | exit 0; precache manifest under cap; route chunks shrink |
| Typecheck/Lint | `tsc --noEmit` / `eslint --max-warnings 0` | exit 0 |

## Suggested executor toolkit

- `matchMedia` hook or container query for the single responsive list; existing `Pilih`/`Table`/`Card` components stay.

## Scope

**In scope**:
- `Saldo.tsx` (one responsive list replacing the dual branches; capped history with explicit "menampilkan N terbaru" note; `await import('xlsx')` in `ekspor`)
- `Rekap.tsx`, `UangMakan.tsx` (dynamic xlsx import only)
- `Saldo.test.tsx`, `Rekap.test.tsx` (selector updates: `findAllBy` → `getBy` where duplication disappears; keep the xlsx `vi.mock` shape — dynamic import still resolves through it)
- Optional: route-level `lazy` for the three Kelola routes ONLY if the build report shows it is needed for the precache cap; otherwise document the measurement and skip

**Out of scope** (do NOT touch):
- Filter/sort/export semantics (plans 005/006/011), backend paging (spike plan ranks it; here only a client cap + label), other routes

## Git workflow

- Branch: `advisor/015-render-weight`
- Commit style: `perf(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Single responsive list (Saldo first)

Render one list whose layout switches on viewport (matchMedia hook), deleting the second branch and its duplicated handlers. Update tests to single-match selectors.

**Verify**: focused Saldo tests pass; manual or jsdom check both breakpoints render one copy.

### Step 2: Lazy xlsx in all three handlers

Replace the three top-level imports with `const XLSX = await import('xlsx')` inside each `ekspor` (make handlers async; keep button disabled state honest during load).

**Verify**: export tests pass unmodified in intent (adjust for async); `vite build` bundle report shows the parser out of the initial shell.

### Step 3: Cap history with label

Cap the rendered/exported history (e.g. newest 200) with an explicit "menampilkan 200 terbaru" note; export builds from the same capped set (or a dedicated bounded query — prefer the capped set, note the choice).

**Verify**: full suite green; build exit 0; precache under cap.

## Test plan

- Updated selectors are the regression pin; one new test for the cap label.
- Pattern: existing export tests; add bundle-size note (before/after chunk sizes) to your report.

## Done criteria

- [ ] One list copy in DOM per row; parser out of initial shell; history bounded + labeled
- [ ] R-03/R-35 evidence: breakpoints + click-through recorded in report (or explicitly marked jsdom-only)
- [ ] Full suite 0 failed; build + `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- MatchMedia approach breaks the a11y tree in tests (report; fall back to CSS-only with a comment).
- History cap hides data HR needs unannounced (the label is mandatory, not optional).
- Drift from excerpts.

## Maintenance notes

- New lists must render once responsively; reviewers should reject new dual-branch lists.
- If backend paging lands (spike 021), replace the client cap with it.
