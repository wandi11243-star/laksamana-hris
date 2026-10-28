# Plan 001: Quarantine or fix the one red ubah-shift test

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/Pengajuan.test.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: tests
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

The full web suite is 369/370 with one pre-existing failure in the ubah-shift submit flow. A permanently red suite masks regressions in the highest-churn area (pengajuan flows) and erodes the verification baseline every later plan depends on. This plan makes the gate green again first.

## Current state

- The failing file is the crew submission flow test:
  - `apps/web/src/halaman/Pengajuan.test.tsx` — ubah-shift submit test (`FormUbahShift` context + single submit after review, around lines 119-164).
- Repo verification commands (verified during recon):
  - `pnpm --filter web exec vitest run src/halaman/Pengajuan.test.tsx`
  - `pnpm --filter web exec tsc --noEmit -p tsconfig.json`
  - `pnpm --filter web exec eslint <files> --max-warnings 0`
- Convention: Indonesian test names; mock `ApiError` pattern exists in sibling tests (do not copy its code-less flaw; construct the real error, see plan 002).

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused test | `pnpm --filter web exec vitest run src/halaman/Pengajuan.test.tsx` | all pass (after fix) |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint apps/web/src/halaman/Pengajuan.test.tsx --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/halaman/Pengajuan.test.tsx`
- `apps/web/src/halaman/Pengajuan.tsx`, `apps/web/src/halaman/pengajuan/FormUbahShift.tsx` (read-only unless the bug is in the mock, not the component; fix the mock first)

**Out of scope** (do NOT touch):
- Any other test or component file
- Backend `laksamana-api` (separate repo, read-only)
- Lockfiles, configs, CI

## Git workflow

- Branch: `advisor/001-red-test-gate`
- Commit style: `test(pengajuan): ...` (matches repo `test(...): ...` messages)
- Do NOT push or open a PR. Do NOT touch the `main` checkout; work only in the provided worktree.

## Steps

### Step 1: Reproduce and capture the failure

Run `pnpm --filter web exec vitest run src/halaman/Pengajuan.test.tsx` and save the full assertion diff (expected vs received, failing test name).

**Verify**: command exits non-zero with exactly the known 1 failure → proceed. If it passes, STOP (already fixed; report back).

### Step 2: Root-cause (mock vs component)

Compare the failing assertion against `FormUbahShift.tsx` submit logic and its existing passing siblings. Check: changed copy/selector, date/fixture drift, `idempotency_key` shape, mock URL mismatch.

**Verify**: one-paragraph diagnosis written in your report (which side is stale) → proceed.

### Step 3: Fix (prefer mock/fixture correction)

If the mock/fixture drifted, correct it. If the component regressed, fix minimally. Only if neither is safely fixable in S effort: `it.skip` the single test with a comment referencing this plan (`plans/001-*.md`) and the reason.

**Verify**: `pnpm --filter web exec vitest run src/halaman/Pengajuan.test.tsx` → all pass (or 1 skipped with comment).

### Step 4: Full gate

Run full suite + typecheck + lint on touched files.

**Verify**: full suite 0 failed (excluding an explicit skip), `tsc` exit 0, `eslint --max-warnings 0` exit 0.

## Test plan

- The fixed/skipped test itself is the regression test.
- Pattern: existing `Pengajuan.test.tsx` structure; do not invent a new harness.

## Done criteria

- [ ] Focused file passes (or 1 explicit skip with reason + plan reference)
- [ ] Full `vitest run` has 0 failed
- [ ] `tsc --noEmit` exits 0, `eslint --max-warnings 0` exits 0
- [ ] No files outside scope modified (`git status`)
- [ ] `plans/README.md` status row updated

## STOP conditions

- The failure is in a file outside scope (component shared by other flows and the fix would change behavior) — report instead of widening.
- The codebase drifted from "Current state" excerpts.
- A step's verification fails twice after a reasonable fix attempt.

## Maintenance notes

- Future failing tests must follow the same rule: fix immediately or skip-with-reference; never let the suite stay red.
- Reviewer: check the skip (if any) names the follow-up owner.
