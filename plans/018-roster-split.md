# Plan 018: Split the Roster god-file (characterization tests first)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/Roster.tsx apps/web/src/halaman/kelola/Roster.test.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P3
- **Effort**: L
- **Risk**: MED
- **Depends on**: plans/001-red-test-gate.md (green gate before a large move)
- **Category**: tech-debt
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

`Roster.tsx` (1416 lines) is an order of magnitude larger than the next Kelola screens, owns every recent roster feature, and mixes grid/rekap/activity/editor/HR-note concerns — every roster change risks conflicts and untestable interactions. Extraction has started (`GridRoster.tsx`, `EditorSelRoster.tsx`, `AlatIsi.tsx`) but stalled. This plan finishes the split safely: characterization tests first, then extract.

## Current state

- Sizes (verified): `Roster.tsx: 1416` vs next-largest 752 (`Pengaturan`), 625 (`ProfilKaryawan`); git log shows 4 recent roster feature commits landing in the same file.
- Existing extraction precedent: `GridRoster.tsx`, `EditorSelRoster.tsx`, `AlatIsi.tsx` (mirror their module boundaries).
- Existing coarse tests: `Roster.test.tsx` (extend, do not replace).
- antislop active: during — no visual redesign; keep tokens/components; grid interactions must keep 44px targets and keyboard operability (R-03/R-32).

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/Roster.test.tsx` | all pass (grows during plan) |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck/Lint | `tsc --noEmit` / `eslint --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `apps/web/src/halaman/kelola/Roster.tsx` → composition root + co-located extracted panels (`TabRekap`, `TabAktivitas`, editor state machines) following the existing `GridRoster`/`AlatIsi` pattern
- `Roster.test.tsx` (characterization tests first)

**Out of scope** (do NOT touch):
- Roster behavior or copy (pure move; any intentional change is a separate plan)
- Backend, other screens

## Git workflow

- Branch: `advisor/018-roster-split`
- Commits: one per extracted panel (`refactor(roster): ...`); pure moves verifiable per commit
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Characterization tests (do NOT extract yet)

Add tests pinning current tab behavior (grid, rekap tab, aktivitas tab, editor open/save/cancel, HR note) against the unmodified file.

**Verify**: new tests pass on unmodified code; full suite green. This is the safety net — do not proceed with red tests.

### Step 2: Extract panel by panel

One panel per commit: move code unchanged, update imports, keep `Roster.tsx` as composition. After each move, run focused tests.

**Verify**: focused tests pass after every commit; `tsc` clean.

### Step 3: Full gate

**Verify**: full suite green; lint clean; `wc -l Roster.tsx` significantly reduced with no behavior diff (characterization tests prove it).

## Test plan

- Step-1 characterization tests are the deliverable's core; extraction adds no new behavior tests.

## Done criteria

- [ ] `Roster.tsx` is composition + state wiring only; panels live in co-located modules
- [ ] Characterization tests green before AND after; full suite 0 failed
- [ ] `plans/README.md` updated

## STOP conditions

- Characterization tests expose behavior nobody can pin (ambiguous current behavior — report and extract only the unambiguous panels).
- Any move changes behavior (failing pin test) — revert that commit and report.
- Drift from excerpts.

## Maintenance notes

- Future roster features go in panel modules; reviewers should reject new concerns added to the composition root.
