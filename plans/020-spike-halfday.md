# Spike 020: Half-day duration and overlap/holiday guard (design)

> **Executor instructions**: This is an investigation + design spike, not a
> build. Do NOT change production code. Answer the owner questions with
> evidence and write the report. Then update the status row in `plans/README.md`.
>
> **Drift check (run first)**: confirm these paths still exist: `apps/web/src/halaman/pengajuan/FormIzinCuti.tsx`, `packages/api/src/types.ts` (`PengajuanBody`), `apps/web/src/lib/data/libur-2027.ts`, `apps/web/src/halaman/kelola/ImporLibur.tsx`.
> On mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2 (spike)
- **Effort**: M (investigation)
- **Risk**: LOW (no code changes)
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Split-shift crew cannot file half-day leave (the dominant real partial-absence case), and overlapping or holiday-spanning filings reach HRD undetected → approve→payroll disputes. The calendar data the guard needs is already in-repo (`libur-2027.ts:34-41` seeds cuti-bersama; `ImporLibur.tsx:177-179` has the opt-in). Audit §8.2 + Talenta §2.2 reference: FULL/HALF-before-after-break/Hourly-30-min, DUPLICATE/CONFLICT/OVERLAP bottom sheet. Hourly is explicitly deferred (ceiling, not target).

## Current state (verify each)

- `FormIzinCuti.tsx` + `PengajuanBody` model only `dari`/`sampai` full-day ranges (no `durasi`/`sesi`).
- No overlap check against other pending requests; no holiday warning in web code.
- Owner decisions required: session model (before/after-break?), holiday-spanning = reject vs warn, half-day precedes hourly (confirm).

## Commands you will need

| Purpose | Command | Expected |
|---------|---------|----------|
| Verify model | `grep -n "dari\|sampai\|durasi\|sesi" apps/web/src/halaman/pengajuan/FormIzinCuti.tsx packages/api/src/types.ts` | no durasi/sesi fields |
| Verify calendar data | `sed -n '25,50p' apps/web/src/lib/data/libur-2027.ts` | seeded dates present |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 (unchanged) |

## Scope

**In scope**: report `plans/020-halfday-spike-report.md` (owner Q&A on session semantics with recommendation, additive-column migration sketch `durasi` nullable default FULL, UI warn-vs-block matrix in Indonesian copy, explicit hourly deferral).

**Out of scope**: any production edit; payroll interplay decisions (owner + backend repo).

## Git workflow

- Branch: `advisor/020-spike-halfday`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Evidence pass

Verify the model gap + calendar data + existing validation patterns (how `FormUbahShift` shows context/sends once — the UX precedent for warn-vs-block).

**Verify**: evidence table in report → proceed.

### Step 2: Write the report

Report: recommended session model with trade-offs, migration sketch (additive, backfill of historic rows as FULL), UI matrix (overlap → block with copy; holiday-spanning → warn with copy; both drafts in Indonesian), hourly deferral rationale, open questions for owner.

**Verify**: every owner question has a recommendation + cost-of-wrong note.

## Done criteria

- [ ] Report exists and is decision-ready (owner can answer without reading code)
- [ ] No production file modified; `plans/README.md` updated

## STOP conditions

- Backend already models `durasi` (then this becomes a build plan — report with evidence).
- Drift from excerpts.

## Maintenance notes

- The follow-up build needs an additive migration first (no destructive change); historic rows backfill as FULL.
- antislop active: during — warn/block copy stays in existing dialog patterns; Indonesian, no em dashes.
