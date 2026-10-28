# Plan 011: Shared export helper and shared search filter

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/Saldo.tsx apps/web/src/halaman/kelola/Rekap.tsx apps/web/src/halaman/kelola/UangMakan.tsx apps/web/src/halaman/kelola/PengajuanKelola.tsx apps/web/src/halaman/kelola/saldo-helpers.ts`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: plans/006-export-hardening.md, plans/009-divisi-keys.md (same export blocks and list files; rebase onto both)
- **Category**: tech-debt
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Three Kelola screens repeat `book_new → json_to_sheet → book_append_sheet → writeFile` with hand-maintained legend rows (filenames already drifted: `saldo-YYYY-MM-DD.xlsx` vs `rekap-absensi-YYYY-MM.xlsx` vs `uang-makan-YYYY-MM[-draft].xlsx`), and three screens inline the same `trim().toLocaleLowerCase('id')` filter idiom. One helper each ends the drift.

## Current state

- Export blocks: `Saldo.tsx:116-133` (3-sheet Ringkasan/Riwayat/Keterangan), `Rekap.tsx:62-69` (3-sheet Ringkasan/Harian/Keterangan), `UangMakan.tsx:90-93` (1-sheet). Row mappers stay per screen (`barisRingkasanSaldo`, `barisRingkasan`, …).
- Search copies: `saldo-helpers.ts:43-47` (`filterSaldo` — the extracted version), `PengajuanKelola.tsx:62-67`, `Rekap.tsx:49-52` (inline copies over different field sets).
- Sanitizer from plan 006 lives at the mapper level — the new helper must call mappers, never bypass them.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/Saldo.test.tsx src/halaman/kelola/Rekap.test.tsx` | all pass (filenames unchanged) |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- Create `apps/web/src/lib/ekspor-xlsx.ts` (`eksporXlsx(namaBerkas, lembar: [nama, baris][])`) + `apps/web/src/lib/saring.ts` (`saringTeks(baris, q, ambil)`)
- Rewire the 3 export blocks + 3 filter sites to them; keep filenames, sheet names, and legend wording byte-identical

**Out of scope** (do NOT touch):
- Mapper logic, sanitizer, thresholds, column renames (behavior freeze — this plan is a pure move)
- Dynamic import of xlsx (plan 015), backend

## Git workflow

- Branch: `advisor/011-shared-helpers`
- Commit style: `refactor(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Export helper

Create `lib/ekspor-xlsx.ts`; rewire the three call sites to pass through it. Filenames/sheet names/legends unchanged.

**Verify**: `tsc --noEmit` exit 0; existing export tests pass unmodified.

### Step 2: Search helper

Create `lib/saring.ts` generic over a field-selector; `filterSaldo` and the two inline copies delegate to it (server-side `q` in `PerubahanProfilKelola` stays server-side — document the rule in a comment: paged lists filter server-side, short client lists use `saringTeks`).

**Verify**: focused tests pass.

### Step 3: Full gate

**Verify**: full suite green; lint clean.

## Test plan

- No new behavior tests (pure refactor); existing export/filter tests are the pin. If a test asserts the old inline structure, update minimally and note why.

## Done criteria

- [ ] One export path, one search idiom; filenames/sheets/legends byte-identical
- [ ] Sanitizer still applied (plan 006 tests pass unmodified)
- [ ] Full suite 0 failed; `tsc` + `eslint` clean; `plans/README.md` updated

## STOP conditions

- Any export output differs (failing content test) — revert that hunk and report.
- Drift from excerpts.

## Maintenance notes

- New exports/filters must use these helpers; reviewers should reject new inline copies.
