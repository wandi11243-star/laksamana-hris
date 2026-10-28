# Plan 007: Inbox honesty (self-decision guard, sort-label truthfulness)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/KotakKeputusan.tsx apps/web/src/lib/keputusan.ts apps/web/src/halaman/kelola/KotakKeputusan.test.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/002-test-mocks.md (uses `galat()` in the new tests)
- **Category**: bug
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

HR can attempt to approve their own request from the inbox (the primary decision surface) and only learn it is forbidden from a 403, while the history screen already disables the buttons with an explanation. Separately the inbox promises "oldest waiting first" but sorts leave requests by leave start date, so backdated leave floats up and far-future leave sinks regardless of actual wait.

## Current state

- `apps/web/src/lib/keputusan.ts:62-67` sets inbox time from leave start: `waktu: msTanggal(tgl_mulai)`; `:108-109` sorts all five queues by that `waktu`; `KotakKeputusan.tsx:358` promises "Yang paling lama menunggu ada di atas". `Pengajuan` (`packages/api/src/types.ts:329-347`) carries `berubah` but no submitted-at field (unlike koreksi/profil/ubah with `diajukan_at`). `lamaMenunggu` (`keputusan.ts:45-51`) clamps negative diffs to 0, so future-dated items render "Menunggu 0 menit".
- `PengajuanKelola.tsx:69 + :334-339` already implements the `milikSendiri` guard (needs `today` lookup) with disabled Setujui/Tolak + note; `KotakKeputusan.tsx:220-247` `PanelPengajuan` has no such guard.
- Convention: server stays authoritative (403); client disable is courtesy with reason text in Indonesian.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/KotakKeputusan.test.tsx` | all pass incl. 2 new |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/halaman/kelola/KotakKeputusan.tsx` (mirror `milikSendiri` disable + note in `PanelPengajuan`; honest sort label)
- `apps/web/src/lib/keputusan.ts` (label-only change: expose what is sorted; do NOT invent a timestamp)
- `KotakKeputusan.test.tsx` (2 new cases)

**Out of scope** (do NOT touch):
- Backend submitted-at field (needs `laksamana-api` migration — explicitly deferred; the label fix IS this plan's scope)
- Decision POST bodies (plan 003), other queues

## Git workflow

- Branch: `advisor/007-inbox-honesty`
- Commit style: `fix(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Mirror the self-decision guard

Reuse the `today`-lookup pattern from `PengajuanKelola` in `PanelPengajuan`: when the request's `user_id` equals the current user, disable Setujui/Tolak with the same explanatory note text. Keep the server 403 as authority (no logic change on failure paths).

**Verify**: `tsc --noEmit` exit 0.

### Step 2: Honest sort labeling

Change the inbox header/label so it no longer claims wait-time order for leave items while the key is `tgl_mulai` (e.g. "Diurutkan per tanggal mulai cuti" for the leave queue; keep "paling lama menunggu" only where `waktu` is a true submission time). Alternatively sort leave items by `berubah` recency — NO, do not; `berubah` is a version token, not a clock. Label only.

**Verify**: focused tests pass.

### Step 3: Tests

Add: (a) own-request panel shows disabled buttons + note; (b) label test asserting the honest sort copy.

**Verify**: full suite green; lint clean.

## Test plan

- Cases above in `KotakKeputusan.test.tsx`; use `galat()` where errors are simulated.

## Done criteria

- [ ] Inbox own-request can no longer be submitted blindly (disabled + reason; 403 path untouched)
- [ ] No copy claims wait-order where start-date order is used
- [ ] Full suite 0 failed; `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- A true `diajukan_at` exists server-side after all (check `generated.ts`/openapi first; if present, use it as the key instead of relabeling and note the upgrade).
- Drift from excerpts.

## Maintenance notes

- When the backend adds a submission timestamp (spike plan 021 ranks it), replace the label with the real wait-order key.
- antislop active: during — copy changes stay in existing components/tokens; Indonesian, no em dashes, AA contrast kept.
