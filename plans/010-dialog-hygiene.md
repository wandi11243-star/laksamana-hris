# Plan 010: Dialog hygiene (reset on close, one width token)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/PengajuanKelola.tsx apps/web/src/halaman/kelola/Saldo.tsx apps/web/src/halaman/kelola/Rekap.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/003-berubah-token.md (same `PengajuanKelola.tsx`; rebase onto it)
- **Category**: tech-debt
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Stale rejection `nota`/`salah` survive dialog close and reappear on next open; worse, the `useTanyaBuang` dirty-guard can prompt "Buang perubahan?" for text the user never typed. Separately the same file uses 36rem for the decision dialog and 34rem for its own confirm dialog, and raw RAC `Dialog` widths are hand-maintained in four places while `LembarBawah` documents `ringkas = 36rem` as canonical.

## Current state

- `PengajuanKelola.tsx:60` — close is `() => setDipilih(null)` with no reset (vs `PutuskanUbahShift.tsx:51-58` and `PerubahanProfilKelola.tsx:217-236`, which reset `nota`/`salah` when the id becomes null). Clearing happens only on open (`:86`, `:183`) and never after successful `putuskan` or on guarded close.
- `Saldo.tsx:336-343` — `onOpenChange` only `setDialog(false)`; `simpan` clears user/delta/catatan on success but not `salah`/`ok` on close.
- Widths: `PengajuanKelola.tsx:287` (36rem) vs `:357` (34rem); `Rekap.tsx:157` (34rem); `Saldo.tsx:342` (36rem). Canonical token: `LembarBawah.tsx:24-26,55` (`ringkas = 36rem, lebar = 48rem`) + `LembarBawah.css:215`.
- antislop active: during — no visual redesign; keep tokens/components; copy stays Indonesian.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx src/halaman/kelola/Saldo.test.tsx` | all pass incl. 2 new |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `PengajuanKelola.tsx` (close-reset effect + 34rem → 36rem confirm)
- `Saldo.tsx` (dialog close resets `salah`/`ok`; 36rem already correct — verify only)
- `Rekap.tsx` (34rem → canonical; verify `LembarBawah pusat ukuran=ringkas` equivalence first — if not equivalent, keep raw Dialog but unify to 36rem and note why)
- Tests for the reset behavior (2 new)

**Out of scope** (do NOT touch):
- Decision/cancel logic (plans 003), export logic, backend, other screens' dialogs

## Git workflow

- Branch: `advisor/010-dialog-hygiene`
- Commit style: `refactor(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Close-reset effects

Mirror the sibling `id === null → reset` effect in `PengajuanKelola` (clears `nota`/`salah`) and in `Saldo` dialog close (clears `salah`/`ok`; keep input values? No — clear those too on close without success? Decide: match siblings = clear all; record the choice).

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Width unification

Unify the three 34rem usages to the 36rem canonical width (or `LembarBawah pusat ukuran="ringkas"` where equivalent — prefer the token component when the dialog is a short centered form; keep raw `Dialog` only where `LembarBawah` behavior differs, with a comment).

**Verify**: focused tests pass.

### Step 3: Tests

Add: reopen-after-close shows clean state (no stale nota/salah); dirty-guard does not trigger on fresh open.

**Verify**: full suite green; lint clean.

## Test plan

- Cases above in the touched test files; existing dialog tests are the pattern.

## Done criteria

- [ ] No stale dialog state across close/open; `grep -rn "34rem" apps/web/src/halaman/kelola` empty (or only justified exceptions with comments)
- [ ] Full suite 0 failed; `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- `LembarBawah` changes dialog behavior (focus trap/phone sheet) in a way tests catch — keep raw Dialog + 36rem and note why.
- Drift from excerpts.

## Maintenance notes

- New Kelola dialogs must use the canonical width and reset-on-close; reviewers should reject new raw width literals.
