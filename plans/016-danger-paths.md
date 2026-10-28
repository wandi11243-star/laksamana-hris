# Plan 016: Pin the dangerous paths with failure tests

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/PengajuanKelola.tsx apps/web/src/halaman/pengajuan/DaftarPengajuan.tsx apps/web/src/halaman/kelola/Saldo.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/002-test-mocks.md, plans/003-berubah-token.md, plans/005-saldo-overview.md, plans/006-export-hardening.md (tests the behavior those plans land; rebase onto all four)
- **Category**: tests
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

The money/data-adjacent branches have zero tests: double-decision conflicts, failed refund-cancels, adjust overdrafts showing `sisa`/`butuh`, and silently-zeroed balances. A regression here ships user-facing misinformation with a green suite. This plan pins each branch after the behavior plans land.

## Current state

- Untested branches (all read directly):
  - `PengajuanKelola.tsx:122-128` (`version_conflict`/`already_decided` → "Sudah diputus") and `:135-152` (`batalkan` catch for 409/422/403/404 per the comment at `:146`); tests cover only the happy cancel (`PengajuanKelola.test.tsx:75-85`).
  - `halaman/pengajuan/DaftarPengajuan.tsx:98-109` (`batal` catch → `salahBatal`; no failure test). NOTE: path cited from audit; verify it exists in Step 1 — if the file/component moved, STOP and report the actual location.
  - `Saldo.tsx:158-167` (adjust overdraft with `sisa`/`butuh` details; `Saldo.test.tsx` covers only client-side delta validation).
  - `Saldo.tsx:47-53` area (partial `allSettled` rejection handling — asserts plan 005's warning/exclusion, not zero rows).
- Factory `galat()` from plan 002 is available for coded rejections.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx src/halaman/kelola/Saldo.test.tsx` (+ DaftarPengajuan test file once located) | all pass incl. 5 new |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck/Lint | `tsc --noEmit` / `eslint <touched> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- Test files only (plus minimal test-ids in components if an element is unqueryable — prefer role/text queries first)
- 5 new cases: conflict-coded `post` keeps dialog state correct; `del` rejection surfaces server text; crew-cancel failure surfaces `salahBatal`; adjust overdraft shows sisa/butuh; one rejected balance fetch renders the plan-005 warning (never a zero row)

**Out of scope** (do NOT touch):
- Production behavior (if a test exposes a real bug, file it in your report; do not fix here)
- Backend, unrelated screens

## Git workflow

- Branch: `advisor/016-danger-paths`
- Commit style: `test(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Locate and confirm

Confirm each branch location (especially `DaftarPengajuan`); if any moved, STOP and report actual paths.

**Verify**: list of 5 confirmed locations in your report → proceed.

### Step 2: Write the 5 failure tests

Use `galat()` with the exact codes (`version_conflict` 409, `already_decided` 409, overdraft `saldo_kurang` 422 with `details: {sisa, butuh}`, generic 500 for the fallback). Assert rendered Indonesian copy exactly.

**Verify**: each new test fails without production changes? No — these assert existing behavior, so they must PASS immediately (they pin, not drive). If any fails, that is a behavior bug: STOP and report it (do not fix here).

### Step 3: Full gate

**Verify**: full suite green; lint clean.

## Test plan

- The 5 cases above; pattern: existing happy-path tests in the same files.

## Done criteria

- [ ] 5 failure-path tests pass against unchanged behavior
- [ ] Full suite 0 failed; `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- A new test fails on current behavior (behavior bug — report with evidence, do not fix).
- A cited file moved (report actual location).
- Drift from excerpts.

## Maintenance notes

- These pins turn future behavior changes into loud failures; whoever changes the branch must update the pin deliberately.
