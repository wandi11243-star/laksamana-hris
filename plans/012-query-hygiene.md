# Plan 012: One `useToday` hook with shared key and staleTime

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/lib/query-aman.ts apps/web/src/lib/query.ts apps/web/src/halaman/Kalibrasi.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: M
- **Risk**: MED
- **Depends on**: none (wide but mechanical; rebase onto latest `main` before starting)
- **Category**: perf
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

`useQueryAman(['today'], …)` appears in ~20 components with ad-hoc `enabled` expressions and no `staleTime`, so every Kelola mount refetches `/hris/me/today`; `Kalibrasi.tsx:43-47` uses raw `useQuery(['today'])`, bypassing the `sesiMati → keluar()` logout. One hook fixes the fetch storm and the auth bypass together.

## Current state

- `apps/web/src/lib/query-aman.ts:9` builds `useQuery` with no `staleTime`/`gcTime`; app default in `apps/web/src/lib/query.ts:3-10` sets only `retry: 1, refetchOnWindowFocus: false`.
- `Kalibrasi.tsx:43-47` raw `useQuery(['today'])` vs `query-aman.ts:10-12` logout-on-dead-session; `:51` shows the `staleTime: Infinity` precedent for the model query.
- ~20 `['today']` literals, e.g. `TataLetakKelola.tsx:134`, `Beranda.tsx:61`, `Roster.tsx:69` and `:1286` (twice in one file), `Shift.tsx:38`, `Pengaturan.tsx:105`, `Persetujuan.tsx:23`, `Riwayat.tsx:245`, `FormKoreksi.tsx:46`.
- Post-mutation screens already call explicit `refetch()` — keep those; staleness must not hide fresh writes.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/Beranda.test.tsx` | all pass |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Suggested executor toolkit

- Keep per-screen `enabled` composition at call sites; only the key + fetcher + `staleTime` centralize.

## Scope

**In scope**:
- Create `apps/web/src/lib/today.ts` (`KUNCI_TODAY`, `useToday(opsi?)` via `useQueryAman`, `staleTime: 60_000`)
- Migrate all `['today']` literals (including the double in `Roster.tsx` and the raw one in `Kalibrasi.tsx` → `useQueryAman`)
- One logout-flow test (dead session on `today` routes to `/masuk`)

**Out of scope** (do NOT touch):
- Fetch logic or response shape; `enabled` semantics (preserve each call site's expression)
- Backend session/token lifetime (needs backend coordination — explicitly deferred)

## Git workflow

- Branch: `advisor/012-today-hook`
- Commit style: `refactor(web): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Hook

Create `lib/today.ts`; migrate 3 call sites (Beranda, TataLetakKelola, Kalibrasi) as proof.

**Verify**: `tsc --noEmit` exit 0; focused Beranda tests pass.

### Step 2: Roll out + logout test

Migrate the rest (mechanical); add the dead-session test (reject `today` with `unauthenticated`, assert logout routing; use `galat()` from plan 002).

**Verify**: full suite green.

### Step 3: Post-mutation check

Grep for `refetch()` after writes touching today-dependent data; confirm each surviving path still refreshes (list them in your report).

**Verify**: lint clean.

## Test plan

- New: dead-session routing test; keep one `staleTime` assertion (cache hit on immediate remount — assert second mount issues no fetch).
- Pattern: existing `Beranda.test.tsx` mount helper.

## Done criteria

- [ ] `grep -rn "'today'" apps/web/src` shows only `lib/today.ts` + call-site key reference
- [ ] No raw `useQuery(['today'])` remains; dead-session test passes
- [ ] Full suite 0 failed; `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- A screen depends on always-fresh `today` (high-frequency punch clock?) — keep that call site on `staleTime: 0` with a comment and list it, do not force the default.
- Token-lifetime change needed (backend-owned — report, do not implement).
- Drift from excerpts.

## Maintenance notes

- New `today` reads must use the hook; reviewers should reject raw literals.
- If mutations ever stop refetching, check this hook's `staleTime` first.
