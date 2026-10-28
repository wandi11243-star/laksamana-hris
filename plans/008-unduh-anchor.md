# Plan 008: Fix authenticated downloads (attached anchor, deferred revoke)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/lib/unduh.ts apps/web/src/halaman/Kalibrasi.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: bug
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Attachment downloads click a detached anchor and revoke the blob URL synchronously, which silently fails on Firefox and strict Safari (revoke-before-flush) — exactly the evidence-download path the inbox depends on. Chrome's leniency masks it.

## Current state

- `apps/web/src/lib/unduh.ts:22-35`:
```ts
const blob = await res.blob();
const url = URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = nama;
a.click();
URL.revokeObjectURL(url);
```
- Same pattern at `apps/web/src/halaman/Kalibrasi.tsx:171-174`.
- No existing unit test covers the helper (jsdom `createObjectURL` needs a stub — stub it in the new test).

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| New test | `pnpm --filter web exec vitest run src/lib/unduh.test.ts` | all pass |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint apps/web/src/lib/unduh.ts apps/web/src/lib/unduh.test.ts --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/lib/unduh.ts` (append anchor, click, remove, defer revoke)
- `apps/web/src/halaman/Kalibrasi.tsx` (same fix at its download site)
- Create `apps/web/src/lib/unduh.test.ts`

**Out of scope** (do NOT touch):
- Auth headers, caching (`no-store` stays), preview path `pratinjauTerlindungi` (read-only blob for in-page view — caller revokes; leave it)
- Any UI copy

## Git workflow

- Branch: `advisor/008-unduh-anchor`
- Commit style: `fix(web): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Helper fix

Append the anchor to `document.body`, click, remove, and defer `URL.revokeObjectURL` with `setTimeout(..., 0)` (plus a comment why: flush-before-revoke for Firefox/Safari).

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Kalibrasi site

Apply the same append/defer pattern at `Kalibrasi.tsx:171-174`.

**Verify**: typecheck clean.

### Step 3: Test

New `unduh.test.ts`: stub `URL.createObjectURL`/`revokeObjectURL` + fake fetch blob; assert anchor was attached to DOM on click and revoke deferred (not called synchronously). Use fake timers.

**Verify**: new tests pass; full suite green; lint clean.

## Test plan

- Cases: attached-on-click; deferred revoke; error path (`!res.ok` throws Indonesian message) unchanged.

## Done criteria

- [ ] Both download sites append + defer-revoke
- [ ] New tests pass; full suite 0 failed; `tsc` + `eslint` clean
- [ ] `plans/README.md` updated

## STOP conditions

- jsdom cannot support the stub approach (report; keep the source fix with manual Firefox/Safari verification note).
- Drift from excerpts.

## Maintenance notes

- Any future blob download must use `unduhTerlindungi`; reviewers should reject new ad-hoc anchor code.
