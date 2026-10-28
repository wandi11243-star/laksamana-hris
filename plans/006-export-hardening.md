# Plan 006: Harden the Saldo export (formula sanitization, identity, one threshold)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola/saldo-helpers.ts apps/web/src/halaman/kelola/Saldo.tsx apps/web/src/halaman/kelola/Saldo.test.tsx`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW
- **Depends on**: plans/004-tanggal-wib.md, plans/005-saldo-overview.md (same files; rebase onto both, in that order)
- **Category**: security
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

The HR export writes user-influenced text (`catatan`, `sumber`) verbatim into spreadsheet cells — a leading `=HYPERLINK…` executes when opened. The Riwayat sheet also lacks owner identity (unattributable audit artifact) and the badge/label/export disagree on the hangus count (screen says 14-day, export uses the raw ~30-day server set, label can pair a count with an already-past date).

## Current state

- `apps/web/src/halaman/kelola/saldo-helpers.ts:65-86`:
```ts
export function barisRingkasanSaldo(baris: SaldoRow[]) { ... hangus_jumlah: r.PH.hangus_dekat.length ... }
export function barisRiwayatSaldo(mutasi: MutasiItem[]) {
  return mutasi.map((m) => ({ tanggal, jenis, delta, sumber, catatan, kedaluwarsa: m.kedaluwarsa ?? '' }));
}
```
- `apps/web/src/halaman/kelola/Saldo.tsx:116-133` builds 3 sheets and `writeFile`; badge at `:170-175` counts `hitungHangusDekat(r, 14)` but labels with unfiltered `kedaluwarsaTerdekat(r)`:
```ts
const dekat = hitungHangusDekat(r, 14);
if (dekat.length === 0) return null;
const t = kedaluwarsaTerdekat(r) ?? '';
```
- `hitungHangusDekat` filters `sisa >= 0 && <= ambang`; `kedaluwarsaTerdekat` includes already-expired dates.
- antislop active: during — no visual redesign; keep existing `Badge`/table; copy stays Indonesian.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Focused tests | `pnpm --filter web exec vitest run src/halaman/kelola/saldo-helpers.test.ts src/halaman/kelola/Saldo.test.tsx` | all pass incl. new |
| Full suite | `pnpm --filter web exec vitest run` | 0 failed |
| Typecheck | `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `pnpm --filter web exec eslint <touched files> --max-warnings 0` | exit 0 |

## Scope

**In scope**:
- `saldo-helpers.ts` (sanitize helper, identity columns, single filtered set + `hitunganHangus` used by all three consumers)
- `Saldo.tsx` (badge + export call sites only)
- `saldo-helpers.test.ts`, `Saldo.test.tsx` (new cases)

**Out of scope** (do NOT touch):
- Loader/truncation states (plan 005), date module (plan 004), other screens, backend

## Git workflow

- Branch: `advisor/006-export-hardening`
- Commit style: `fix(kelola): ...`
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: One filtered set

Add `hitunganHangus(baris, ambang = 14)` returning `{ daftar, terdekat }` derived from the SAME `sisa >= 0 && <= ambang` filter (reuse plan-004 WIB day math). Use it in badge, label, and `barisRingkasanSaldo` (replace raw `hangus_dekat.length`); record the threshold in the Keterangan sheet row.

**Verify**: existing helper tests pass unmodified except the export-count expectation you intentionally update.

### Step 2: Sanitize every exported string cell

Add `selBersih(nilai)` prefixing a single quote when the first character is `=`, `+`, `-`, or `@` (also cover tab/CR-led strings). Apply at `barisRingkasanSaldo`/`barisRiwayatSaldo` string fields (`nama`, `sumber`, `catatan`, `kedaluwarsa` untouched as date text unless triggered).

**Verify**: new unit test with hostile `catatan` (`=HYPERLINK("http://x","klik")`) asserts the escaped cell.

### Step 3: Identity + scope in Riwayat

Add `user_id`/`nama` columns per riwayat row (thread the owner from the selected user, not per-row fetch) and rename the sheet/file to reflect single-user scope when a user is selected (e.g. sheet `Riwayat-u-ayu` capped at a sane length, filename `saldo-<tgl>-<user>.xlsx`; full-list filename keeps `saldo-<tgl>.xlsx`).

**Verify**: export tests assert identity cells + scope-dependent names; full suite green; lint clean.

## Test plan

- Unit: hostile-catatan sanitization; threshold-set consistency (badge count == export count == label date source).
- Component: export with selected user → scoped sheet/file names.
- Pattern: existing `saldo-helpers.test.ts` + `Saldo.test.tsx` xlsx mock.

## Done criteria

- [ ] `grep -rn "json_to_sheet" apps/web/src` sites pass through the sanitizer (all 3 call sites in this file)
- [ ] Badge/label/export agree; Keterangan documents the 14-day rule
- [ ] Riwayat rows attributable; full suite 0 failed; `tsc` + `eslint` clean
- [ ] `plans/README.md` updated

## STOP conditions

- Sanitization breaks a legitimate leading character HR relies on (report with example; do not silently strip data — prefix, never delete).
- Drift from excerpts.

## Maintenance notes

- When plan 012 extracts the shared export helper, the sanitizer moves with it — keep it at the mapper level, not per screen.
- Reviewer: open the produced file in a spreadsheet once and confirm the hostile cell is inert text.
