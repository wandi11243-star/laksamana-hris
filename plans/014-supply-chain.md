# Plan 014: Supply-chain hygiene (xlsx registry pin, one TypeScript major)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/package.json package.json packages/api/package.json pnpm-lock.yaml`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: migration
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Every clean install and CI run pulls the HR export parser from `cdn.sheetjs.com` with no registry provenance and no integrity metadata, and the monorepo typechecks shared `packages/api` types under two different TypeScript majors (6.0.3 vs ^5.6.3). One bad CDN day or one compiler-behavior skew costs a build the team cannot explain.

## Current state

- `apps/web/package.json:35`: `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"`; `pnpm-lock.yaml:3439` resolves it as a bare tarball URL. The repo's own ORT handling (`scripts/salin-ort.mjs:1-3`) states the opposite policy: "self-hosted (never CDN)".
- TypeScript: root `package.json:15` + `packages/api:16` + `packages/wajah` use `^5.6.3`; `apps/web/package.json:51` uses `6.0.3` (`pnpm-lock.yaml:3177` vs `:3182`).
- Verification for this plan: `pnpm install --frozen-lockfile` + existing export tests + `pnpm -r typecheck`.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Install | `pnpm install --frozen-lockfile` | exit 0 |
| Export tests | `pnpm --filter web exec vitest run src/halaman/kelola/Saldo.test.tsx src/halaman/kelola/Rekap.test.tsx` | all pass |
| Typecheck all | `pnpm -r typecheck` | exit 0 |
| Lint | `pnpm --filter web exec eslint src/halaman/kelola/Saldo.tsx --max-warnings 0` | exit 0 (sanity) |

## Scope

**In scope**:
- `apps/web/package.json` (xlsx → registry version or `file:`-vendored tarball with recorded hash; if vendoring, add the artifact + document why in a comment)
- Root TypeScript pin (one major workspace-wide; prefer downgrading `web` to the shared 5.x line unless the 6.x-only feature in use is load-bearing — check first)
- Regenerated `pnpm-lock.yaml`

**Out of scope** (do NOT touch):
- Any source code (if `tsc` fallout requires source changes beyond trivial type fixes, STOP and report — that is a separate plan)
- Version bumps of anything else; `pnpm update` hygiene

## Git workflow

- Branch: `advisor/014-supply-chain`
- Commit style: `chore(deps): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: xlsx provenance

Replace the URL dep with a registry release (or vendored tarball). Regenerate the lockfile. Confirm the resolved bytes still satisfy the existing export tests.

**Verify**: install exit 0; export tests pass.

### Step 2: One TypeScript

Align the major; run `pnpm -r typecheck`. Fix only trivial fallout in place; anything structural → STOP and report as its own plan.

**Verify**: `pnpm -r typecheck` exit 0; full web suite green.

## Test plan

- Existing export tests pin xlsx behavior; `pnpm -r typecheck` pins the compiler alignment.

## Done criteria

- [ ] No URL dependency remains for xlsx; lockfile records registry/integrity provenance
- [ ] One TS major across workspaces; `pnpm -r typecheck` exit 0
- [ ] Export tests + full suite green; `plans/README.md` updated

## STOP conditions

- The chosen xlsx release changes export bytes (content-test diff) — report, do not re-baseline silently.
- TS alignment needs source changes beyond trivial fixes — split into a new plan.
- Drift from excerpts.

## Maintenance notes

- Renovate/bot updates now cover xlsx; reviewers should reject new URL dependencies (cite the ORT self-hosting precedent).
