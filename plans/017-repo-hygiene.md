# Plan 017: Repo hygiene (env example, gen:api fail-loud, tracked audit, ghost cleanup, docs pointers)

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**: `git status --porcelain docs/; git diff --stat 9d59e3d..HEAD -- README.md apps/web/README.md packages/api`
> If in-scope files changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `9d59e3d`, 2026-10-28

## Why this matters

Fresh clones silently target the wrong API (build-time-baked base URL, no warning), contract drift between backend openapi and `packages/api` is invisible (generator exits 0 on missing input; package lint/test are echo stubs), the 67 KB parity audit that justifies shipped P0 work is untracked, and deploy topology is tribal knowledge. All docs/config-only, zero behavior risk.

## Current state

- No `.env*` exists at root or `apps/web/`; `.gitignore:10` whitelists `!.env.example` (expects one never added). Required vars: `VITE_API_BASE_URL` (+ default in `apps/web/vite.config.ts:8`), `VITE_FACE_BASE_URL` (`vite.config.ts:12`, undocumented), `OPENAPI_SRC` (`packages/api/scripts/gen-api.mjs:10`, undocumented), `HRIS_FACE_SECRET` (+`KID`/`PORT`/`WAJAH_WORKER`/`WAJAH_MODEL_DIR`, only in `apps/wajah/README.md:38-47`).
- `packages/api/scripts/gen-api.mjs:15-22` exits 0 with a console log when `openapi.json` is missing (silent no-op); `packages/api/package.json:11-12` lint/test are `echo` stubs, so root `pnpm -r` always passes for this package.
- `?? docs/audit-paritas-talenta-pengajuan-transaksi.html` (67,535 bytes, untracked); both shipped plan docs cite it as Spec. `apps/console/` holds only `node_modules/`, no source. Root `README.md:9-21` omits `apps/wajah` service + `/face/*` Traefik split (`vite.config.ts:10-12`).
- Stale-but-live confusion: `docs/rencana-unduh-data.md` superseded by `rencana-wajah-server.md` (S8) without a DEPRECATED banner; `apps/web/README.md:57-60` already reflects S8.
- DESIGN.md is a Miro-marketing analysis (frontmatter `name: Miro-design-analysis`, 825 lines), not the HRIS system; the real adaptations (R-11/R-25 overrides, Noto fallback) live only in `apps/web/src/gaya/token.css:3-12`.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Typecheck | `pnpm -r typecheck` | exit 0 |
| Lint | `pnpm -r lint` | exit 0 (will now actually lint `packages/api` if you add a real script — see steps) |
| Verify tracking | `git status --porcelain docs/ | grep audit` | empty (tracked) |

## Scope

**In scope** (docs/config only):
- Create `.env.example` (root) covering the vars above (names + example values only — NEVER real secrets; face secret gets a placeholder)
- `gen-api.mjs`: `--check` mode for CI (non-zero exit on drift); wire into `.github/workflows/ci.yml` (read it first; minimal diff)
- `packages/api/package.json`: replace echo stubs with real `tsc`/`vitest` (or drop the scripts so `pnpm -r` surfaces the gap — pick one, record why)
- `git add docs/audit-paritas-talenta-pengajuan-transaksi.html` (or Markdown export if you can convert losslessly — prefer tracking as-is; do NOT rewrite content)
- Delete `apps/console/` (verify no Dokploy/CI reference first via grep) or document its purpose
- README pointer block (root + `apps/web/README.md`): plans dir, audit doc, wajah service + `/face/*` routing, baked-base-URL rebuild note
- `docs/rencana-unduh-data.md`: DEPRECATED banner + link to `rencana-wajah-server.md`
- `DESIGN.md`: rename to `DESIGN-miro-referensi.md` + 20-line `DESIGN.md` shim (alpha pin, R-11/R-25 overrides, font fallback, owner date) — keep `token.css` comments as detail

**Out of scope** (do NOT touch):
- Any source code behavior, secrets rotation, CI restructuring beyond the one check step
- Husky/hooks, postinstall changes (explicitly deferred — note in report)

## Git workflow

- Branch: `advisor/017-repo-hygiene`
- Commit style: `docs(repo): ...` / `chore(repo): ...` (one commit; docs+config only)
- Do NOT push or open a PR. Work only in the provided worktree.

## Steps

### Step 1: Env example + README pointers + audit tracking + banners

Create `.env.example`; add the pointer blocks; `git add` the audit HTML; add DEPRECATED banner.

**Verify**: fresh-clone checklist in your report (file list); `git status` shows only intended paths.

### Step 2: gen:api check + api scripts + console ghost + DESIGN shim

Implement `--check`, CI wire-up, real-or-dropped api scripts, console deletion decision, DESIGN rename+shim.

**Verify**: `pnpm -r lint` / `pnpm -r typecheck` exit 0; CI yaml parses (no CI run needed — note it).

## Test plan

- No unit tests (docs/config). Verification = commands above + `git status` review of every touched path.

## Done criteria

- [ ] `.env.example` exists; audit tracked; ghost resolved; banners/shims in place
- [ ] `gen:api --check` fails loudly on drift (demonstrate with a temp mismatch, then restore)
- [ ] `pnpm -r lint` / `typecheck` meaningful for `packages/api`
- [ ] `plans/README.md` updated

## STOP conditions

- A "required" env var turns out optional (verify each against code before documenting).
- `apps/console` is referenced by deploy config (keep + document instead of deleting).
- Drift from excerpts.

## Maintenance notes

- New env vars must land in `.env.example` the same PR; reviewers should reject undocumented vars.
- Husky/hooks + postinstall cost remain open (noted, not done).
