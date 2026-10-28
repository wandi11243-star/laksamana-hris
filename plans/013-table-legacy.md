# Plan 013: Remove the TanStack Table `/legacy` compat path

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/PengajuanKelola.tsx apps/web/src/halaman/kelola/Rekap.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/003-berubah-token.md, plans/010-dialog-hygiene.md (same file; rebase onto both)
- **Category**: migration
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

`PengajuanKelola.tsx` is the only consumer of `@tanstack/react-table/legacy` in the repo. The deprecated entry point blocks any Table v9 upgrade (or silently breaks this one screen when `/legacy` is removed), and new screens have two table idioms to copy. The six columns are static accessors plus one action cell — the core API (or plain mapped rows like `Rekap`) covers it.

## Current state

- `PengajuanKelola.tsx:4-7,100-104` — sole `/legacy` import (`legacyCreateColumnHelper`, `useLegacyTable`, with an apologetic cast at `:102`); `Rekap.tsx:144-150` builds the same `Table/TableHeader/TableBody` primitives directly without it.
- No sorting/pagination state lives in the table instance (columns are display-only accessors + action cell).
- `grep -rn "react-table/legacy" apps/web/src` must show only this file (verify in Step 1; a second consumer changes the scope — STOP and report).

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx` | all pass unmodified |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/halaman/kelola/PengajuanKelola.tsx` (columns → core column defs, or plain mapped rows if that matches `Rekap` better; delete the `/legacy` import + cast)

**Out of scope** (do NOT touch):
- Column content/order, filter/dialog/refund logic (plans 003/010), other screens, dependency version bumps

## Git workflow

- Branch: `advisor/013-table-legacy`
- Commit style: `refactor(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Confirm sole consumer

Run the grep; if more than this file imports `/legacy`, STOP and report the list.

**Verify**: single consumer confirmed → proceed.

### Step 2: Rewrite columns

Reimplement the six columns with core column defs (or `Rekap`-style plain rows if the table instance carries no state worth keeping — prefer whichever deletes more code while keeping rendered output identical).

**Verify**: existing `PengajuanKelola.test` assertions pass unmodified (same headers, cells, action button); `tsc` clean.

### Step 3: Full gate

**Verify**: full suite green; lint clean; `grep -rn "react-table/legacy" apps/web/src` empty.

## Test plan

- No new tests (behavior-preserving rewrite pinned by existing tests).

## Done criteria

- [ ] No `/legacy` import remains; cast deleted
- [ ] Rendered output identical (existing tests unmodified and green)
- [ ] Full suite 0 failed; `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- A second `/legacy` consumer exists.
- Hidden table state (sort/filter/pagination inside the instance) surfaces — report instead of reimplementing state.
- Drift from excerpts.

## Maintenance notes

- New tables must use the core API; reviewers should reject `/legacy` imports.
