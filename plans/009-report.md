# Report 009: Unify the `kelola-divisi` query key types

- **Status**: DONE (with one pre-existing, unrelated test failure noted below)
- **Branch**: `advisor/009-divisi-keys`, worktree `/tmp/opencode/hris-009`
- **Commit**: `ab18fea` — `refactor(kelola): namespace divisi ringkas query key` (not pushed, per plan)
- **Plans index**: NOT updated — `plans/` does not exist in the worktree (session-local
  directory in the main checkout only); index maintenance left to the reviewer.

## Step 1 — Canonical split decision

- `Divisi` defined once at `packages/api/src/types.ts:733` (full shape:
  `id, kode, nama, jenis, urutan, aktif, anggota, kepala, berubah`).
- No `DivisiItem` type exists anywhere in `packages/api/src`. Both
  `organisasi/DaftarDivisi.tsx:3` and `organisasi/DetailDivisi.tsx:3` do
  `import { ..., type Divisi as DivisiItem, ... }` — it is a **pure alias**,
  not a ringkas variant. Same endpoint (`/hris/kelola/divisi`), same type.
- Per plan ("if the shapes are actually identical, note it and still namespace"),
  renamed the two alias call sites to the existing `['kelola-divisi-ringkas']` key,
  matching the precedent at `PerubahanProfilKelola.tsx:79` (and `RiwayatRoster.tsx:60`,
  which also uses the ringkas key with `Divisi[]` from the same endpoint).
- No third shape found — STOP condition not triggered. Drift check clean:
  `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/kelola` was empty before edits,
  and all 12 excerpt line numbers matched live code (plus two unlisted-but-consistent
  sites: the `KUNCI.divisi` factory and `RiwayatRoster.tsx:60`).

## Step 2 — Rename (3 files, key-only + factory registration)

1. `apps/web/src/halaman/kelola/organisasi/DaftarDivisi.tsx:20`:
   `['kelola-divisi']` → `['kelola-divisi-ringkas']`
2. `apps/web/src/halaman/kelola/organisasi/DetailDivisi.tsx:20`: same rename
3. `apps/web/src/halaman/kelola/organisasi/kontrak.ts:17`: added
   `divisiRingkas: ['kelola-divisi-ringkas']` to `KUNCI` — **required, not optional**:
   `Organisasi.tsx:57` invalidates via `for (const k of Object.values(KUNCI))`,
   so without this the renamed panels would stop refreshing after write
   (React Query prefix-match on `['kelola-divisi']` does not cover the ringkas key).
   No edit needed in `Organisasi.tsx` itself; the loop picks up the new key.
   Only other `KUNCI` importer (`ProsesKeluar.tsx:15`) uses `KUNCI.struktur`
   explicitly — unaffected.

Post-change key census (`grep -rho "'kelola-divisi[^']*'"`): exactly two families —
`'kelola-divisi'` ×11 (10 `Divisi[]` reads + `KUNCI.divisi` factory),
`'kelola-divisi-ringkas'` ×5 (2 renamed alias reads + 2 pre-existing `Divisi[]`
reads + `KUNCI.divisiRingkas`). No shared-key cross-typing: the only
`DivisiItem[]` sites now sit on the ringkas key next to identical `Divisi[]`
payloads from the same endpoint.

## Verification (all run in worktree; `pnpm install --frozen-lockfile --prefer-offline` was needed first — `tsc` binary missing before install)

| Command | Result |
|---|---|
| `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| `pnpm --filter web exec eslint src/halaman/kelola/organisasi/{DaftarDivisi,DetailDivisi,kontrak}.tsx?ts --max-warnings 0` | exit 0 (run from `apps/web`, paths relative to package) |
| `pnpm --filter web exec vitest run src/halaman/kelola/organisasi` | 7 files, 29/29 passed |
| `pnpm --filter web exec vitest run src/halaman/kelola/Roster.test.tsx` | 17/17 passed (in isolation) |
| `pnpm --filter web exec vitest run` (full) | 74/75 files, **378/379 passed**; sole failure `Pengajuan.test.tsx > form ubah shift...` |

The one full-suite failure is **pre-existing and unrelated**: it fails identically on
clean HEAD `9d59e3d` (verified via `git stash` + rerun), the file contains zero
references to `kelola-divisi`, and earlier full runs showed a fluctuating failure set
(2 failed → 1 failed) plus transient `Roster.test.tsx` timeouts under parallel load —
all consistent with a flaky environment, not this rename.

## Self-review

- Diff is 3 insertions, 2 deletions across 3 files; no fetch logic, guards, UI, or
  type definitions touched — in scope.
- Did not create a separate `KUNCI_DIVISI` factory next to `karyawan/kontrak.ts`;
  extending the existing colocated `KUNCI` keeps `Organisasi.tsx:57` working with
  zero further edits, which a new parallel factory would not have achieved.
- No test asserts the literal key (grep over `*.test.*` for `kelola-divisi` in
  `Pengajuan.test.tsx` and `Roster.test.tsx`: 0 hits), so no test updates needed.

## Concerns

1. `Pengajuan.test.tsx > form ubah shift...` fails on clean HEAD — pre-existing,
   recommend separate triage (flaky; failure count varied run to run).
2. Naming debt (out of scope, noting only): the `Divisi as DivisiItem` alias in the
   two renamed files now suggests a distinct shape that does not exist, and the
   `-ringkas` key holds the full-weight payload. A follow-up could drop the alias;
   left untouched per plan scope.
3. `plans/README.md` status row not updated (directory absent from worktree) —
   reviewer to flip 009 to done.
