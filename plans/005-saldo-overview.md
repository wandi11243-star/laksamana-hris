# Plan 005: Honest Saldo overview (truncation notice, failed-fetch state, 403 state)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/Saldo.tsx apps/web/src/halaman/kelola/Saldo.test.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/004-tanggal-wib.md (uses the WIB helpers; rebase onto it)
- **Category**: bug
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

The overview silently caps at 100 roster members while the footer claims completeness, renders failed fetches as zero balances (a fabricated baseline HR might act on), and coerces 403s into an empty-list fallback. Three small state changes make the screen honest without any backend work.

## Current state

- `apps/web/src/halaman/kelola/Saldo.tsx:40-58`:
```ts
async function muatDaftar(pengguna: PenggunaResponse | null): Promise<SaldoRow[]> {
  if (pengguna && pengguna.pengguna.length > 0) {
    const daftar = pengguna.pengguna.slice(0, 100);
    const hasil = await Promise.allSettled(...);
    // rejection branch pushes { saldo: 0 ... } rows
    ...
  return klien.get<SaldoRow[]>('/hris/balances');
}
```
- `penggunaQ` at `:81-90` coerces 403/`forbidden` to `{ pengguna: [] }`, which falls through to the unscoped `/hris/balances` fetch at `:57`.
- Footer counts only loaded rows; export covers the same truncated set.
- Conventions: `StatusAsync` + `cobaLagi` + `offline`; `Card role=status` for empty; Indonesian copy; `pesanError(e.code, e.message)`; 390px/1366px light/dark must hold.
- antislop active: during — match existing tokens/components; one-line reason per visual decision (R-31); no new palettes.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/Saldo.test.tsx src/halaman/kelola/saldo-helpers.test.ts` | all pass incl. 3 new |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/halaman/kelola/Saldo.tsx` (loader return type, states, footer/export labels)
- `apps/web/src/halaman/kelola/Saldo.test.tsx` (3 new cases)

**Out of scope** (do NOT touch):
- Export cell sanitization/columns (plan 006), date math (plan 004), backend, other screens

## Git workflow

- Branch: `advisor/005-saldo-overview`
- Commit style: `fix(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Loader returns honesty metadata

Change `muatDaftar` to return `{ baris, totalRoster, gagal: string[], terpotong: boolean }`: collect rejected user ids instead of zero rows (exclude them), set `terpotong = pengguna.pengguna.length > 100`, keep `totalRoster`. Update the single caller and the export/filters to use `.baris`.

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Three UI states

- Truncation: when `terpotong`, a `Card role=status` notice "Menampilkan 100 dari N orang. Persempit pencarian." plus export filename/labels scoped to the visible subset.
- Failed fetches: retryable warning banner listing count with `cobaLagi` (refetch daftar); failed ids excluded from list/export, never zero rows.
- 403: propagate a dedicated "Tidak punya akses daftar orang." empty state; skip the fallback fetch in that case (add an explicit `ditolak` flag from `penggunaQ` instead of coercing to `[]`).

**Verify**: focused tests pass.

### Step 3: Tests

Add: (a) 101-member roster → notice + 100 rows; (b) one rejected fetch → warning + exclusion (no zero row); (c) 403 → access-denied state, no fallback fetch (assert fetch mock never called with `/hris/balances'` unscoped).

**Verify**: full suite green; lint clean.

## Test plan

- Mount helper in `Saldo.test.tsx` already mocks `/hris/pengguna` and `/hris/balances?user=` — extend the pengguna payload and reject one fetch.
- Cases above; Indonesian assertions match rendered copy exactly.

## Done criteria

- [ ] No zero-fabricated rows; no silent truncation; no 403 masquerading
- [ ] Footer/export honestly scoped; 3 new tests pass; full suite 0 failed
- [ ] `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- The roster endpoint shape differs from `PenggunaResponse` (report; do not reshape the API).
- Fix requires backend paging (out of scope — the notice IS the fix here).
- Drift from excerpts.

## Maintenance notes

- When a bulk/paged overview endpoint lands (spike plan 021), delete the 100-cap + notice and fetch server-side.
- Reviewer: verify no real user id appears in test fixtures.
