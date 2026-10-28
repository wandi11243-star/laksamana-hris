# Plan 009: Unify the `kelola-divisi` query key types

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: tech-debt
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Ten screens share the React Query key `['kelola-divisi']` but two of them type it as `DivisiItem[]` while the rest use `Divisi[]`. One cache entry serves both shapes, so whichever screen fetches first wins and the other renders a mistyped payload (blank rows or `undefined`, never a type error because both cast at the fetch boundary).

## Current state

- Same key, two generics (verified by grep):
  - `Divisi[]`: `Shift.tsx:41`, `AktivitasRoster.tsx:117`, `Roster.tsx:130`, `TambahKaryawan.tsx:118`, `ProfilKaryawan.tsx:130`, `DaftarKaryawan.tsx:104`, `Rekap.tsx:42`, `PohonStruktur.tsx:123`, `TanggaJabatan.tsx:21`, `DetailJabatan.tsx:18`
  - `DivisiItem[]`: `organisasi/DaftarDivisi.tsx:20`, `organisasi/DetailDivisi.tsx:20`
- Correct precedent: `PerubahanProfilKelola.tsx:79` already uses `['kelola-divisi-ringkas']` for the variant shape.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- The 12 files above (key rename only, no logic change)
- Optional: one `KUNCI_DIVISI`/`KUNCI_DIVISI_RINGKAS` factory next to `karyawan/kontrak.ts:8-11` (`KUNCI_KARYAWAN` precedent) if it stays a pure move

**Out of scope** (do NOT touch):
- `Divisi` vs `DivisiItem` type definitions (no type change; if the shapes are actually identical, note it and still namespace the keys)
- Fetch logic, enabled guards, UI

## Git workflow

- Branch: `advisor/009-divisi-keys`
- Commit style: `refactor(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Decide the canonical split

Read both types (`Divisi`, `DivisiItem` in `packages/api`). If `DivisiItem` is the ringkas variant, rename those two call sites to `['kelola-divisi-ringkas']` (matching the existing precedent). If they are the same shape, still namespace and note it.

**Verify**: decision recorded in your report with file:line for both types.

### Step 2: Rename

Apply the key change; no other edits.

**Verify**: `grep -rn "'kelola-divisi'" apps/web/src` shows exactly two key families; `tsc --noEmit` exit 0; full suite green; lint clean.

## Test plan

- No new tests (mechanical rename); existing screen tests cover rendering. If a test asserts the literal key, update it and note why.

## Done criteria

- [ ] One key per shape; no shared-key cross-typing
- [ ] Full suite 0 failed; `tsc` + `eslint` clean
- [ ] `plans/README.md` updated

## STOP conditions

- A third shape uses the same key (report all three; do not merge shapes).
- Drift from excerpts.

## Maintenance notes

- New divisi fetches must reuse the namespaced keys; reviewers should reject new raw `['kelola-divisi']` literals for variant shapes.
