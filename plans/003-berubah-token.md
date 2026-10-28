# Plan 003: Send `berubah` version token on request decisions and cancel

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/PengajuanKelola.tsx apps/web/src/halaman/kelola/KotakKeputusan.tsx apps/web/src/halaman/Persetujuan.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/002-test-mocks.md (uses the `galat()` factory for the new conflict tests)
- **Category**: bug
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Two HR operators deciding (or canceling) the same leave request concurrently last-write-wins: the decision POSTs never send the `berubah` version token, so the `version_conflict`/`already_decided` recovery branches ("Sudah diputus. Daftar dimuat ulang.") are dead code on exactly the path that claims them. Punch/koreksi flows already send `berubah`; requests must match.

## Current state

- `apps/web/src/halaman/kelola/PengajuanKelola.tsx:107-133` — decision posts only `{status, nota}`, yet handles `version_conflict`/`already_decided` at `:122-128`:
```ts
await klien.post(`/hris/requests/${dipilih.id}/decision`, {
  status,
  nota: nota.trim() === '' ? undefined : nota.trim(),
});
```
- Same file `:135-152` — `batalkan()` calls `klien.del(...)` with no version/idempotency key.
- `apps/web/src/halaman/kelola/KotakKeputusan.tsx:225-236` — inbox `PanelPengajuan` decision posts omit `berubah` (contrast the same file `:151-155`, which sends it for punch flows).
- `apps/web/src/halaman/Persetujuan.tsx:149-161` — crew `LembarMinta` decision posts omit `berubah` (contrast `PutuskanKoreksi.tsx:85-88`, which sends it).
- Display already shows the token: `PengajuanKelola.tsx:315` renders `versi data {dipilih.berubah}` — read path only.
- Convention: Indonesian copy; match errors by `e.code`, never message strings; `pesanError(e.code, e.message)` for display.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx` | all pass incl. 2 new |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/halaman/kelola/PengajuanKelola.tsx` (decision + cancel)
- `apps/web/src/halaman/kelola/KotakKeputusan.tsx` (inbox panel decision only)
- `apps/web/src/halaman/Persetujuan.tsx` (crew decision only)
- Corresponding test files (add conflict-path tests with `galat('version_conflict', …, 409)`)

**Out of scope** (do NOT touch):
- Backend (the server already understands `berubah` on sibling endpoints; no contract change claimed here — if the server rejects the field, STOP and report)
- `saldo-helpers.ts`, export logic, styling/widths (plans 005-011)

## Git workflow

- Branch: `advisor/003-berubah-token`
- Commit style: `fix(pengajuan): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Send `berubah` in the three decision POSTs

Add `berubah: <item>.berubah` to each decision body (`PengajuanKelola putuskan`, Kotak `PanelPengajuan`, `Persetujuan LembarMinta`). Keep `status`/`nota` handling identical.

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Send `berubah` on cancel

Include the token in `batalkan()` (query/body per the existing `del` helper shape — check `packages/api/src/client.ts` `del` signature first; if it takes no body, send as query param and note it; if neither fits, STOP and report).

**Verify**: typecheck clean.

### Step 3: Tests

Add: (a) decision POST asserts `berubah` in the request payload; (b) 409 `version_conflict` rejection shows "Sudah diputus" and refetches (use `galat()` from plan 002; if plan 002 is not merged in your worktree, inline a minimal real `ApiError` and note the duplication).

**Verify**: focused file passes; full suite green; lint clean.

## Test plan

- New tests in the touched test files; pattern: existing happy-path tests in the same files.
- Cases: payload contains version; conflict code → resolved UI state.

## Done criteria

- [ ] All three decision POSTs + cancel send `berubah`
- [ ] New conflict tests pass; full suite 0 failed
- [ ] `tsc` + `eslint` clean; no other files modified
- [ ] `plans/README.md` status row updated

## STOP conditions

- Server rejects the `berubah` field (contract gap — report, do not invent a new API).
- `klien.del` supports neither body nor query (report the helper limit).
- Drift from excerpts.

## Maintenance notes

- Every future decision/cancel call must send `berubah`; reviewers should reject version-less writes.
- If the backend later requires the token (422 when missing), the client is already compliant.
