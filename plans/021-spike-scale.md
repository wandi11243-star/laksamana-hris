# Spike 021: Scale slice ranking (bulk overview vs import vs server-paged log)

> **Executor instructions**: This is an investigation + ranking spike, not a
> build. Do NOT change production code. Measure, rank with HR input where
> possible, and write the report. Then update the status row in `plans/README.md`.
>
> **Drift check (run first)**: confirm: `apps/web/src/halaman/kelola/Saldo.tsx:38-39` (N+1 comment) and `:42` (100-cap), `packages/api/src/generated.ts:957` (calendar import precedent), plan 005's truncation notice.
> On mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2 (spike)
- **Effort**: S
- **Risk**: LOW (no code changes)
- **Depends on**: none (reads plans 005/006 as context; no rebase needed)
- **Category**: direction
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Three surface asymmetries block scale before any policy engine: export-without-import, overview-without-bulk-endpoint (N+1 capped at 100, silently incomplete above it), adjust-without-server-paged-log. At 100+ crew the daily HR screen is slow and incomplete. This spike ranks overview-vs-import-vs-paging with evidence so P2 (audit §8.3 Transaction API: assign/adjust/end-assignment/import/overview|log/block-leave) ships as increments, and explicitly slices bulk-approve-per-type into the same wave (not P1).

## Current state (verify each)

- `Saldo.tsx:38-39` documents "no bulk overview endpoint… N+1 by design", capped at 100 (`:42`).
- Web has no import path; backend calendar import exists (`generated.ts:957`) as the pattern precedent.
- Adjust `POST /hris/balances/adjust` exists; the log is whole-ledger fetch per user with client pagination only.
- `ringkas()` semantics must be preserved incl. 1-month server `hangus_dekat` vs 14-day badge split.

## Commands you will need

| Purpose | Command | Expected |
|---------|---------|----------|
| Count N+1 cost | `grep -rn "balances?user" apps/web/src` | caller list |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 (unchanged) |

## Scope

**In scope**: report `plans/021-scale-spike-report.md` (ranked slices with filter contract `overview`: periode/policy/divisi reusing `PenggunaResponse` + existing XLSX sheet shapes; import dry-run/preview patterned on calendar import; `semantics-preservation` checklist for `ringkas()`).

**Out of scope**: any production edit; backend implementation (that repo, owner sign-off); generic policy builder (explicitly rejected until these land).

## Git workflow

- Branch: `advisor/021-spike-scale`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Measure

Count overview callers, estimate request volume at 100/200 crew, note export-shape reuse points.

**Verify**: numbers table in report → proceed.

### Step 2: Write the report

Ranked slices (1-2-3) with contracts, preservation checklist, and what stays out (policy engine, roster-leave mixing, English labels per audit's "sengaja TIDAK ditiru").

**Verify**: each slice is independently shippable or marked coupled with why.

## Done criteria

- [ ] Report exists with ranked, shippable slices
- [ ] No production file modified; `plans/README.md` updated

## STOP conditions

- A bulk endpoint already exists server-side (then this becomes a frontend-swap build plan — report with evidence).
- Drift from excerpts.

## Maintenance notes

- Revisit after roster exceeds 100 or HR reports daily pain; import-vs-paging order needs HR frequency input.
