# Payroll HRIS → API Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox syntax.

**Goal:** HRIS (`feat/payroll-hris`) bicara ke backend payroll baru (`feat/payroll-backend`, 18 route `/api/v1/hris/...`): regen tipe dari openapi + adapter server dengan mode Lokal/Server + verifikasi penuh.

**Architecture:** `packages/api/src/generated.ts` diregen dari worktree API (`OPENAPI_SRC` eksplisit). `lib/payroll-api.ts` dapat mode: `lokal` (localStorage, default — tetap fully-working hari ini) / `server` (klien fetch + Bearer `hris_token`, envelope, `pesanError`, idempotency teruskan). Mode di `Pengaturan` Kelola (default lokal). Engine/store lokal tak berubah (dipakai mode lokal + fallback hitung).

**Tech Stack:** pnpm monorepo React 19 + Vite 8, `@laksamana/api` generated, vitest.

**Spec:** openapi backend `feat/payroll-backend` (18 path payroll) + `docs/modules/payroll-hris.md` (backend) + aturan kuesioner (tak berubah).

## Global Constraints

- Bahasa UI Indonesia; komentar Inggris; dummy Rp 3jt di tes.
- `pnpm --filter web typecheck/lint/test` hijau. Tanpa hex/gradient; pil; token; Phosphor; AA.
- generated.ts = hasil mesin (jangan edit manual); commit hasil regen.
- Mode default `lokal` (dev-api belum punya payroll; jangan rusak jalan hari ini).
- Server mode: Bearer `hris_token`, envelope `{data}/{error}`, error Indonesia via `pesanError`, 403/409/422 teruskan ke UI.

## Review Focus

- Tipe regen cocok dengan pemakaian adapter (tak ada `any` bocor).
- Mode server tak mematikan mode lokal (default aman).
- Auth/gate error tampil sebagai pesan Indonesia, bukan crash.

---

### Task 1: Regen tipe API + verifikasi seed server

**Files:**
- Modify: `packages/api/src/generated.ts` (regen; jangan edit manual)
- Test: `pnpm --filter web typecheck`

**Interfaces:**
- Consumes: `/home/dwipapap/Projek/laksamana/laksamana-api/.worktrees/feat-payroll-backend/docs/api/openapi.json` via `OPENAPI_SRC`.
- Produces: tipe `HrisPayroll*`/`HrisLembur*`/`HrisKlaim*`/`HrisSlip*` + klien path siap pakai.

- [ ] **Step 1: Regen**

Run: `OPENAPI_SRC=/home/dwipapap/Projek/laksamana/laksamana-api/.worktrees/feat-payroll-backend/docs/api/openapi.json pnpm --filter @laksamana/api gen:api` (cek `scripts/gen-api.mjs` dukung `OPENAPI_SRC`; bila tidak, tambah dukungan env minimal + doc)
Expected: generated.ts bertambah tipe payroll; `git status` tunjukkan diff hanya generated.

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter web typecheck`
Expected: PASS (abaikan error di luar payroll bila pre-existing — catat).

- [ ] **Step 3: Commit**

```bash
git add packages/api/src/generated.ts packages/api/scripts/gen-api.mjs
git commit -m "feat(payroll): regen tipe dari openapi backend payroll"
```

### Task 2: Adapter mode Lokal/Server

**Files:**
- Modify: `apps/web/src/lib/payroll-api.ts`
- Modify: `apps/web/src/lib/payroll-store/pengaturan.ts` (+ `PayrollPengaturan.tsx` switch mode)
- Test: `apps/web/src/lib/payroll-api.test.ts` (ada? bila belum, buat: mock fetch server vs lokal)

**Interfaces:**
- Consumes: tipe Task 1 + `klien` (`lib/api.ts`) + `getPengaturan`.
- Produces: `payrollApi.get/post/del(path)` → lokal bila `pengaturan.sumberData==='lokal'` (default), server (`klien.get/post/del('/hris/payroll...')` + map envelope/error) bila `'server'`. Mapping path lokal→server terdokumentasi di komentar.

- [ ] **Step 1: Write failing test (server maps envelope, lokal unchanged)**

```ts
it('server mode map data/error; lokal tetap', () => { /* mock klien */ });
```

- [ ] **Step 2: Run → FAIL; Step 3: Implement; Step 4: PASS**

Run: `pnpm --filter web test src/lib/payroll-api.test.ts`
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/payroll-api.ts apps/web/src/lib/payroll-store/pengaturan.ts apps/web/src/halaman/kelola/PayrollPengaturan.tsx
git commit -m "feat(payroll): adapter mode lokal-server"
```

### Task 3: Verifikasi penuh + doc

**Files:**
- Modify: `docs/paralel-talenta.md` (catat mode server + langkah uji vs dev-api lokal)

**Interfaces:**
- Consumes: Task 1–2 + Task 4.
- Produces: `pnpm --filter web typecheck/lint/test` hijau; doc langkah.

- [ ] **Step 1: Run full checks**

Run: `pnpm --filter web typecheck && pnpm --filter web lint && pnpm --filter web test`
Expected: semua hijau (scrollTo jsdom noise OK).

- [ ] **Step 2: Doc + commit**

```bash
git add docs/paralel-talenta.md
git commit -m "docs(payroll): mode server dan uji integrasi"
```

---

### Task 4: Kabelkan layar ke adapter server

**Files:**
- Modify: `apps/web/src/lib/payroll-api.ts` (mapping respons server snake_case → tipe lokal per endpoint)
- Modify: `apps/web/src/halaman/Lembur.tsx`, `apps/web/src/halaman/kelola/PayrollLembur.tsx`
- Modify: `apps/web/src/halaman/Klaim.tsx`, `apps/web/src/halaman/kelola/PayrollKlaim.tsx`
- Modify: `apps/web/src/halaman/kelola/PayrollStruktur.tsx`
- Modify: `apps/web/src/halaman/kelola/PayrollRun.tsx`
- Modify: `apps/web/src/halaman/SlipGaji.tsx`, `apps/web/src/halaman/kelola/PayrollLaporan.tsx`
- Test: perluas `apps/web/src/lib/payroll-api.test.ts` (mapping tiap endpoint + 409/422)

**Interfaces:**
- Consumes: adapter Task 2 + tipe Task 1 + envelope server.
- Produces: tiap layar baca `sumberData`; mode lokal = perilaku lama persis (tanpa regresi); mode server = CRUD via `payrollApi` + map ke tipe lokal + error `pesanError`. Kunci/run/slip/laporan server baca snapshot (jangan hitung ulang di klien).

- [ ] **Step 1: Write failing tests (mapping + 409/422 adapter-level)**

```ts
it('server 409 teruskan kode; map struktur snake→lokal', () => { /* ... */ });
```

- [ ] **Step 2: Run → FAIL; Step 3: Implement mapping + wiring per layar; Step 4: PASS**

Run: `pnpm --filter web test src/lib/payroll-api.test.ts`
- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/payroll-api.ts apps/web/src/lib/payroll-api.test.ts apps/web/src/halaman/Lembur.tsx apps/web/src/halaman/kelola/PayrollLembur.tsx apps/web/src/halaman/Klaim.tsx apps/web/src/halaman/kelola/PayrollKlaim.tsx apps/web/src/halaman/kelola/PayrollStruktur.tsx apps/web/src/halaman/kelola/PayrollRun.tsx apps/web/src/halaman/SlipGaji.tsx apps/web/src/halaman/kelola/PayrollLaporan.tsx
git commit -m "feat(payroll): layar pakai adapter server"
```
