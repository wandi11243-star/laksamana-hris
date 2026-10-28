# Spike 019: Idempotency for CUTI/PH/IZIN requests (design)

> **Executor instructions**: This is an investigation + design spike, not a
> build. Do NOT change production code. Read, verify against both repos,
> answer the questions, and write the report. Then update the status row in
> `plans/README.md`.
>
> **Drift check (run first)**: confirm these paths still exist: `apps/web/src/halaman/pengajuan/FormIzinCuti.tsx`, `apps/web/src/halaman/pengajuan/FormKoreksi.tsx`, `packages/api/src/types.ts`, `apps/web/src/halaman/pengajuan/FormUbahShift.tsx`.
> On mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2 (spike)
- **Effort**: S
- **Risk**: LOW (no code changes)
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Crew on flaky connections double-tap leave submits → duplicate `MENUNGGU` rows HR must reconcile. Koreksi and ubah-shift already send `idempotency_key: kunciBaru()` with server replay (`errors.ts:21` maps `idempotency_bentrok`; `generated.ts:2823,2960,3046` show the pattern); CUTI/PH/IZIN (`FormIzinCuti.tsx`, `PengajuanBody` in `types.ts:349-356`) have no key field. Audit §8.2 P1 specifies: mandatory key max 64, same key+payload → old row, different → 409, UUID per submit.

## Current state (verify each)

- `FormKoreksi.tsx:89` + `FormUbahShift.tsx:89` send the key; `FormIzinCuti.tsx` builds no key.
- Backend is a separate repo (`laksamana-api`, read-only from here): confirm whether `POST /hris/requests` accepts/ignores an `idempotency_key` today (check `docs/api/openapi.json` in that repo + `HrisRequestService`).
- Owner gate: audit marks this "perlu keputusan owner".

## Commands you will need

| Purpose   | Command | Expected |
|-----------|---------|----------|
| Verify frontend | `grep -rn "idempotency" apps/web/src/halaman/pengajuan/ packages/api/src` | list of current senders |
| Verify backend (read-only) | `grep -rn "idempotency" <api-repo>/app/Modules/Hris` | accept vs ignore per endpoint |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 (unchanged code) |

## Scope

**In scope**: investigation + report file `plans/019-idempotency-spike-report.md` (key scope per-user vs global, 409 Indonesian copy draft, frontend slice steps, backend migration sketch: additive nullable column + unique constraint, race note on concurrent same-key).

**Out of scope**: any production edit; backend implementation (that repo plans separately with owner sign-off).

## Git workflow

- Branch: `advisor/019-spike-idempotency` (report file only)
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Confirm the asymmetry and backend stance

Verify the frontend senders + backend accept/ignore matrix.

**Verify**: matrix table in report (endpoint × key support) → proceed.

### Step 2: Write the report

Report: recommended key scope, UUID lifecycle (reinstall resubmit acceptable), 409 copy draft in Indonesian, sequenced slices (frontend-behind-availability → backend column → frontend enablement), explicit non-goals (no batch-idempotency until bulk approve exists).

**Verify**: report answers every question in "Why this matters" or marks it open with an owner.

## Done criteria

- [ ] `plans/019-idempotency-spike-report.md` exists and answers scope/copy/sequence/race questions
- [ ] No production file modified (`git status` shows report + README row only)
- [ ] `plans/README.md` status row updated

## STOP conditions

- Backend already supports the key (then this becomes a build plan — report that with the exact endpoint evidence instead of designing).
- Drift from excerpts.

## Maintenance notes

- The follow-up build plan must wait for backend availability + owner approval; frontend slice ships independently of backend merge.
