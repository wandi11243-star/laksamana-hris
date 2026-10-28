# Plan 004: Single WIB day-math module and migrate all call sites

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/saldo-helpers.ts apps/web/src/halaman/kelola/karyawan/kontrak.ts apps/web/src/halaman/kelola/roster-kelengkapan.ts apps/web/src/halaman/kelola/Beranda.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Four different "today" idioms coexist: saldo expiry uses device-local midnight while roster locks and contract countdowns use Asia/Jakarta. Near midnight (or on misconfigured laptops) the Beranda "saldo perlu perhatian" banner can disagree with the Saldo screen and the roster lock window by one day. One module removes the class of bug.

## Current state

- Device-local pair (the problem), `apps/web/src/halaman/kelola/saldo-helpers.ts:19-31`:
```ts
function selisihHari(dari: string, sampai: string): number {
  const a = new Date(`${dari}T00:00:00`);
  ...
}
function hariIni(): string { ... local parts ... }
```
- WIB precedent (the winner — migrate everything to this semantics), `apps/web/src/halaman/kelola/karyawan/kontrak.ts:38-49`:
```ts
export function hariIniWib(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}
export function sisaHari(tgl: string | null | undefined): number | null { ... Date.parse(`${...}Z`) ... }
```
- Other copies: `apps/web/src/halaman/kelola/roster-kelengkapan.ts:3-12` (`bulanSasaran` via `Date.UTC`), `apps/web/src/halaman/kelola/Beranda.tsx:24-26` (one-off `tanggalHariIni`).
- Existing tests: `saldo-helpers.test.ts`, `roster-kelengkapan.test.ts` (extend, do not replace).

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/saldo-helpers.test.ts src/halaman/kelola/roster-kelengkapan.test.ts` | all pass |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- Create `apps/web/src/lib/tanggal-wib.ts` (`hariIniWib`, `selisihHariWib(a, b)`, `bulanSasaran()` moved here)
- Migrate: `saldo-helpers.ts` (import, delete local pair), `kontrak.ts` (re-export/wrap, keep names working), `roster-kelengkapan.ts`, `Beranda.tsx` one-off
- Extend both test files with a boundary case (23:55 WIB vs 00:05 next day)

**Out of scope** (do NOT touch):
- Any display copy or thresholds (14-day rule unchanged — same numbers, correct timezone)
- Backend, unrelated screens

## Git workflow

- Branch: `advisor/004-tanggal-wib`
- Commit style: `refactor(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: New module

Create `lib/tanggal-wib.ts` with the three functions, English comments, WIB-anchored semantics copied from `kontrak.ts` (do not invent new behavior).

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Migrate call sites one by one

Replace each local idiom with the module import; keep exported names (`sisaHari`, `teksSisa`) working via thin wrappers so other importers are untouched.

**Verify**: focused tests pass after each file.

### Step 3: Boundary tests

Add the WIB midnight-boundary case to both test files (a PH expiring "tomorrow WIB" counted from a device in another zone).

**Verify**: full suite green; lint clean.

## Test plan

- Boundary test is the regression test; existing cases guard the migration.
- Pattern: current `saldo-helpers.test.ts` structure.

## Done criteria

- [ ] One day-math implementation; `grep -rn "T00:00:00')" apps/web/src/halaman/kelola/saldo-helpers.ts` empty
- [ ] All four call sites migrated; no behavior change except timezone correctness
- [ ] Boundary tests pass; full suite 0 failed; `tsc` + `eslint` clean
- [ ] `plans/README.md` status row updated

## STOP conditions

- A call site needs more than date math (report; do not widen).
- Drift from excerpts.

## Maintenance notes

- All future date logic must use `lib/tanggal-wib.ts`; reviewers should reject new `new Date('...T00:00:00')` day math.
- The 14-day badge rule lives in `saldo-helpers.ts` and stays device-independent after this plan.
