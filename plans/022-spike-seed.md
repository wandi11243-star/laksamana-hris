# Spike 022: Lampiran for CUTI/PH and Indonesian leave rules as data (design)

> **Executor instructions**: This is an investigation + design spike, not a
> build. Do NOT change production code. Confirm the UI-vs-contract gap and
> draft the policy table for owner sign-off. Then update the status row in
> `plans/README.md`.
>
> **Drift check (run first)**: confirm: `apps/web/src/halaman/pengajuan/FormIzinCuti.tsx:34` (lampiran required only for IZIN), `packages/api/src/types.ts:349-356` (`PengajuanBody` attachment fields), `Pengajuan.ada_lampiran` support per jenis, `libur-2027.ts` + `ImporLibur` rules-as-data precedent.
> On mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2 (spike)
- **Effort**: S
- **Risk**: LOW (no code changes)
- **Depends on**: none
- **Category**: direction
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

SKD-style audit proof for sick/CUTI leave is today's compliance gap (attachments only for IZIN), while the contract already supports attachments per jenis ("backend sudah dukung" per audit §8.2). Seeding cuti-bersama/unpaid as data removes the next hardcode cycle without building the P2 generic engine (`hris_timeoff_policies` stays a behind-flag design, explicitly NOT this spike).

## Current state (verify each)

- `FormIzinCuti.tsx:34` hard-requires lampiran only for IZIN; contract + `ada_lampiran` support every jenis.
- `libur-2027.ts` + `ImporLibur` prove the rules-as-data pattern works in-repo.
- Audit §8.3 seed set: Tahunan 12, Sakit+SKD, Melahirkan, Menikah, Kematian, Haid, Haji/Umrah, Cuti Bersama potong tahunan, Unpaid potong harian, PH FIFO — with anti-goal "Aturan Indonesia sebagai data, bukan kode" and exclusions (no roster-leave mixing, no English labels).

## Commands you will need

| Purpose | Command | Expected |
|---------|---------|----------|
| Verify gap | `sed -n '25,45p' apps/web/src/halaman/pengajuan/FormIzinCuti.tsx; grep -n "lampiran" packages/api/src/types.ts` | UI-only gate confirmed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 (unchanged) |

## Scope

**In scope**: report `plans/022-lampiran-seed-spike-report.md` (per-jenis attachment policy draft for owner: which jenis requires proof; deduction table draft: cuti-bersama/unpaid/PH semantics; UI slice boundaries: additive optional field, gated on policy flag; data-seed ownership: backend-owned, frontend displays).

**Out of scope**: any production edit; the generic builder; payroll rate decisions (owner + backend).

## Git workflow

- Branch: `advisor/022-spike-seed`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Confirm the gap and precedent

Verify the UI-only gate + contract support + libur precedent.

**Verify**: evidence table → proceed.

### Step 2: Write the report

Per-jenis policy draft + deduction table with MED-risk rows flagged (wrong default deduction hits payroll — each row needs owner sign-off), UI slice plan (ships independent of backend seed), explicit non-goals.

**Verify**: every seed row has an owner-decision checkbox or is marked decided with evidence.

## Done criteria

- [ ] Report exists with policy draft + deduction table + slice boundaries
- [ ] No production file modified; `plans/README.md` updated

## STOP conditions

- The gate is actually backend-enforced (then this is a contract change — report with endpoint evidence).
- Drift from excerpts.

## Maintenance notes

- UI slice (open lampiran field for CUTI/PH) ships without waiting for the seed; antislop active: during — keep existing upload component/patterns, Indonesian copy.
- Reviewer: each MED-risk seed row must show owner sign-off before any build plan references it.
