# Plan 002: Real ApiError test factory and export-content assertions

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/lib packages/api/src`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/001-red-test-gate.md
- **Category**: tests
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Six test files mock `ApiError` as `class extends Error { code = ''; status = 0 }`, so every `pesanError(code, …)` branch renders the generic fallback in tests while production renders code-specific Indonesian messages. The suite passes without ever exercising the mapping it appears to cover. This plan introduces one shared factory producing real coded errors and pins export content plus the dead-session redirect.

## Current state

- The code-less mock appears in (all verified by grep):
  - `apps/web/src/halaman/kelola/PengajuanKelola.test.tsx:10`
  - `apps/web/src/halaman/kelola/RiwayatRoster.test.tsx:11`
  - `apps/web/src/halaman/kelola/PerubahanProfilKelola.test.tsx:11`
  - `apps/web/src/halaman/kelola/KoreksiAbsenKelola.test.tsx:11`
  - `apps/web/src/halaman/kelola/KotakKeputusan.test.tsx:12`
  - `apps/web/src/halaman/kelola/organisasi/GantiAtasan.test.tsx:12`
  - plus `apps/web/src/halaman/Pengajuan.test.tsx:10-17`
- The real class (do not change it):
  - `packages/api/src/client.ts` — `export class ApiError extends Error { code: string; status: number; details?: Record<string, unknown>; constructor(status: number, err: ApiErrorShape) }`
- Export tests assert plumbing only:
  - `apps/web/src/halaman/kelola/Saldo.test.tsx:10-13` mocks `xlsx` and asserts `book_append_sheet` called 3× with sheet names, never cell content. `Rekap.test.tsx:12-13` same shape.
- Session death: `query-aman.ts:10-12` logs out on `sesiMati(error)`; all test files stub `sesiMati: () => false`, so the redirect branch never renders.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx src/halaman/kelola/Saldo.test.tsx` | all pass |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Suggested executor toolkit

- Existing mock to replace per file; `Shift.test.tsx:162` already builds errors with a code — mirror that shape in the factory.

## Scope

**In scope**:
- Create `apps/web/src/lib/test-galat.ts` (factory `galat(code, message?, status?)` returning a real `ApiError`)
- Update the 7 mocks above to use it
- `apps/web/src/halaman/kelola/Saldo.test.tsx`, `apps/web/src/halaman/kelola/Rekap.test.tsx` (assert `json_to_sheet` input rows: key cells for one ringkasan row + one riwayat row)
- Strip saldo session test (locate `StripSaldo` via `grep -rn "StripSaldo" apps/web/src`; if absent, STOP and report): one 401/`unauthenticated` rejection case asserting logout/redirect state

**Out of scope** (do NOT touch):
- Production components (no behavior change in this plan)
- `packages/api/src/client.ts`, `packages/api/src/errors.ts`
- Any plan-003+ behavior files

## Git workflow

- Branch: `advisor/002-test-mocks`
- Commit style: `test(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Factory

Create `apps/web/src/lib/test-galat.ts` exporting `galat(code: string, message = 'Galat uji', status = 422): ApiError` built via the real constructor. Keep the `sesiMati: () => false` stub shape where files already stub it (only change the error construction).

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Roll out to the 7 mocks

Replace each code-less mock with the factory; add at least one coded-error assertion per file where a coded branch exists (e.g. cancel-failure text, conflict text). Do not change unrelated test logic.

**Verify**: focused files pass.

### Step 3: Export content assertions

In `Saldo.test.tsx`, capture the `json_to_sheet` mock arguments and assert key cells (e.g. ringkasan row contains `user_id`/`ph_saldo`, riwayat row contains `tanggal`/`delta`). Mirror minimal coverage in `Rekap.test.tsx` (one ringkasan cell).

**Verify**: focused files pass; assertions fail if a mapper renames a column (sanity: temporarily irrelevant — do not break code to prove it).

### Step 4: Strip session test

Add the 401 rejection case for the balance strip component.

**Verify**: new test passes; full suite green; lint clean.

## Test plan

- New/updated tests live in the files above; no new harness.
- Coverage: one coded error per file, export cell content, dead-session redirect.

## Done criteria

- [ ] `grep -rn "code = ''" apps/web/src` returns no matches
- [ ] Export tests assert cell content, not just call counts
- [ ] Full suite 0 failed; `tsc` + `eslint` clean
- [ ] No production file modified (`git status` shows tests + `test-galat.ts` only)
- [ ] `plans/README.md` status row updated

## STOP conditions

- `StripSaldo` component not found via grep (report path discrepancy instead of guessing).
- A production behavior bug surfaces (file it in your report; do not fix here).
- Drift from "Current state" excerpts.

## Maintenance notes

- All future error-path tests must use `galat()`; reviewers should reject new code-less `ApiError` mocks.
- If `ApiError` gains fields, update the factory once.
