# Report plan 017 — repo hygiene

- Status: DONE (satu commit `f05b3c4` di worktree `advisor/017-repo-hygiene`; tidak push/merge)
- Commit: `docs(repo): hygiene env, gen:api check, audit terlacak, ghost, banner, DESIGN shim`
- Semua kerja di `/tmp/opencode/hris-017`; main checkout hanya dibaca (plan) + laporan ini.

## Implementasi per langkah plan

### Step 1 — env example + README pointers + audit tracking + banner
1. `.env.example` (baru, 23 baris, placeholder saja — tanpa secret asli).
   Setiap var diverifikasi ke kode sebelum didokumentasikan (STOP condition lolos):
   | Var | Status | Sumber |
   |---|---|---|
   | `VITE_API_BASE_URL` | opsional + default `https://dev-api.laksamanamuda.id/api/v1` | `apps/web/vite.config.ts:8` |
   | `VITE_FACE_BASE_URL` | opsional + default `/face/v1` | `vite.config.ts:12` |
   | `OPENAPI_SRC` | opsional (fallback 2 path lain) | `gen-api.mjs:10` |
   | `HRIS_FACE_SECRET` | **wajib** (exit 1 tanpa ini) | `apps/wajah/src/main.ts:22-24,41` |
   | `HRIS_FACE_KID` | opsional, default `utama` | `main.ts:42` |
   | `PORT` | opsional, default `8080` | `main.ts:43` |
   | `WAJAH_WORKER` | opsional, default `4` | `main.ts:44` |
   | `WAJAH_MODEL_DIR` | opsional, default `apps/web/public/models` | `main.ts:26-30` |
2. Pointer README (root + `apps/web/README.md`): indeks `plans/`, audit HTML,
   layanan `apps/wajah` + rute `/face/v1` Traefik/proxy dev, catatan baked-base-URL
   + rebuild. Root `Struktur` dilengkapi `apps/wajah` + `packages/wajah`
   (sebelumnya hilang). Referensi `DESIGN.md` di `apps/web/README.md:28`
   diarahkan ke `DESIGN-miro-referensi.md`.
3. Audit: `docs/audit-paritas-talenta-pengajuan-transaksi.html` disalin byte-identik
   dari main checkout (67.535 byte, cocok) ke worktree lalu `git add` — kini terlacak.
4. `docs/rencana-unduh-data.md`: banner `DEPRECATED (S8)` + link ke
   `rencana-wajah-server.md` di puncak; catatan S8 lama dipertahankan sebagai detail.

### Step 2 — gen:api check + api scripts + console ghost + DESIGN shim
5. `gen-api.mjs --check`: exit `0` cocok, `1` drift/tooling hilang,
   `2` input tak ada (bedakan "tak bisa verifikasi" dari "drift").
   Perilaku non-check byte-identik (sengaja: `writeFileSync` sama, tanpa newline baru).
6. CI (`.github/workflows/ci.yml`, 1 step di job `check`):
   `pnpm --filter @laksamana/api gen:api:check || [ $? -eq 2 ]` —
   drift menggagalkan CI, input hilang hanya peringatan log.
7. `packages/api/package.json`: stub echo `lint`/`test` **dihapus** (bukan diganti).
   Alasan: paket tanpa eslint config, tanpa vitest dep, tanpa file tes —
   stub `echo` memberi sinyal palsu lolos; menambah toolchain lint/test sungguhan
   ke paket ini di luar lingkup (keputusan tooling, bukan hygiene). `typecheck`
   yang sudah nyata (`tsc --noEmit`) dipertahankan + script `gen:api:check` baru.
8. Ghost `apps/console/`: **tidak ada apa-apa yang perlu dihapus** — direktori tidak
   terlacak git maupun ada di worktree (`git ls-files apps/console/` kosong);
   grep `console` (di luar `console.*`) di `.github/`, `apps/web/DEPLOY.md`,
   `pnpm-workspace.yaml`, root `package.json` nol hits. Diputuskan resolved, dicatat.
9. `DESIGN.md` → `git mv` ke `DESIGN-miro-referensi.md` + shim baru 20 baris
   (alpha pin, override R-11/R-25, fallback font Noto, rename `muted`→`pudar`,
   `input`/`destructive`). Komentar `token.css` + `warna.ts` tak disentuh
   (file kode, di luar lingkup).

### Tidak dikerjakan (sesuai lingkup)
- `plans/README.md` **tidak** diupdate: `plans/` untracked di main checkout dan
  di luar worktree; aturan dispatch melarang menyentuh main checkout selain
  laporan ini. Indeks diserahkan ke dispatcher/reviewer pemilik plan.
- Husky/hooks + postinstall (defer eksplisit plan) — dicatat, tidak dikerjakan.

## Verifikasi (perintah + hasil)

- Drift check awal: `git diff --stat 9d59e3d..HEAD -- README.md apps/web/README.md packages/api`
  → kosong (worktree = plan commit, tanpa drift). `git status docs/` bersih.
- `OPENAPI_SRC=<sibling>/openapi.json node scripts/gen-api.mjs --check`
  → `[gen:api:check] DRIFT: …` exit **1** (fail-loud terbukti; checked-in
  `generated.ts` memang basi 385 ins vs spec sibling terkini — ekspektasi, sibling repo bergerak sendiri).
- Tanpa input: `--check` → exit **2** dengan pesan set-OPENAPI_SRC.
- Putaran lolos: backup `generated.ts` → regenerate dari sibling → `--check` exit **0**
  (`cocok dengan …`) → backup dipulihkan; `git status packages/api/src/` bersih.
- `python3 -c yaml.safe_load(ci.yml)` → parses OK, jobs `['check', 'wajah']` (tanpa CI run, sesuai plan).
- `pnpm -r typecheck` → exit **0** (5/5 paket).
- `pnpm -r lint` → exit **0** (4/5 paket; `packages/api` kini di-skip jujur, bukan echo lolos).
- `pnpm -r test` → `apps/web` 1–3 gagal flaky (`Pengajuan.test.tsx`, `Roster.test.tsx`);
  **pre-existing**: gagal identik dengan perubahan di-stash (baseline). Bukan regresi.
- `git status` akhir: hanya 10 path plan (lihat stat); tree bersih pasca-commit.

## Perbaikan lingkungan worktree (bukan perubahan repo, `node_modules/` untracked)
- `pnpm install --frozen-lockfile --prefer-offline` (sesuai brief; sukses 48,8 dtk).
- Skeleton hardlink cacat: 5 dir kosong di `node_modules/@types/` (yargs, yargs-parser,
  3× istanbul — orfan, tak ada di lockfile) di-`rmdir`; root `@types/node` tak lengkap
  dilengkapi via `cp -rn` dari `.pnpm/@types+node@24.19.1`. Tanpa ini `tsc` packages/api
  gagal TS2688 bahkan di baseline. Bila worktree dibuat ulang dan typecheck gagal lagi,
  ulangi langkah ini — bukan bug repo.

## Self-review
- Diff dibaca penuh per path; tanpa perubahan perilaku source (satu-satunya `.mjs`
  yang diubah: cabang `--check` baru + import `readFileSync`/`writeFileSync` di-static-kan,
  output non-check identik).
- Batasan sadar: CI gate lolos-diam bila `OPENAPI_SRC` tak diset (exit 2 ditoleransi) —
  disengaja agar build tak merah permanen; enforcement penuh butuh workflow checkout
  sibling (di luar lingkup, dicatat di concern).
- Komentar kode sumber (`warna.ts`, `token.css`) yang menyebut `DESIGN.md` dibiarkan —
  benar di luar lingkup; shim tetap di path `DESIGN.md` sehingga tak basi total.

## Concern
1. `generated.ts` basi vs sibling adalah drift nyata, bukan artefak — pemilik perlu
   `pnpm gen:api` + commit terjadwal atau workflow lintas-repo.
2. `pnpm -r test` merah di main untuk 2 file flaky (`Pengajuan`, `Roster`) — independen
   dari plan ini; layak entri plan/triage terpisah.
3. `plans/` untracked di main checkout — indeks `plans/README.md` (status TODO plan 017)
   dan keterlacakan plan/report sendiri rapuh sampai direktori itu di-commit.
