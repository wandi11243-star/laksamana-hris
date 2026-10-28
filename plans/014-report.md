# Laporan 014: Supply-chain hygiene (xlsx registry pin, satu TypeScript)

- **Status**: SELESAI (dengan 1 temuan pra-ada di luar cakupan, lihat §5)
- **Cabang**: `advisor/014-supply-chain`, komit `eae6505` (tidak di-push, sesuai rencana)
- **Pelaksana**: subagen, 28 Okt 2026; baseline rencana di komit `9d59e3d`
- **Drift check**: `git diff --stat 9d59e3d..HEAD -- apps/web/package.json package.json packages/api/package.json pnpm-lock.yaml`
  sebelum perubahan → kosong (tidak ada drift; kutipan "Current state" masih akurat)

## 1. Implementasi (hanya manifes + lockfile, tanpa kode sumber)

`apps/web/package.json` (2 baris):

| Sebelum | Sesudah | Alasan |
|---|---|---|
| `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"` | `"xlsx": "0.18.5"` | `0.18.5` adalah rilis registry npm terbaru (`latest`; CDN 0.20.x tidak diterbitkan ke npm). Pin exact mengikuti gaya repo. API yang dipakai (`book_new`, `book_append_sheet`, `json_to_sheet`, `writeFile`) stabil sejak lama. |
| `"typescript": "6.0.3"` | `"typescript": "^5.6.3"` | Turun ke lini 5.x yang dipakai root, `packages/api`, `packages/wajah`. Pemeriksaan empiris: `tsc` 5.9.3 meloloskan seluruh `apps/web` tanpa perubahan sumber → tidak ada fitur khusus 6.x yang load-bearing. |

`pnpm-lock.yaml` diregenerasi via `pnpm install`:

- Entri `xlsx@https://cdn.sheetjs.com/...` (resolusi tarball tanpa integrity) hilang;
  diganti `xlsx@0.18.5` dengan `resolution: {integrity: sha512-dmg3LCjBPHZnQp5/F/…}`
  — sama persis dengan `npm view xlsx@0.18.5 dist.integrity`. Tidak ada sisa `cdn.sheetjs` di lockfile.
- Entri `typescript@6.0.3` hilang; tinggal `typescript@5.9.3` satu-satunya.
- `grep '"https://'` pada keempat `package.json` workspace → nihil (tak ada dep URL tersisa).
- Diff akhir: `apps/web/package.json | 4 +-`, `pnpm-lock.yaml | 180 +++---` (72 tambah, 112 hapus).

Alternatif vendoring (`file:`-tarball 0.20.3) tidak dipakai: uji ekspor lolos identik
dengan 0.18.5 sehingga downgrade tidak mengubah byte perilaku yang dipin (§3),
dan rilis registry menjaga cakupan Renovate sesuai catatan pemeliharaan rencana.

## 2. Verifikasi (semua di worktree `/tmp/opencode/hris-014`)

| Perintah | Hasil |
|---|---|
| `pnpm install --frozen-lockfile` | exit 0 |
| `pnpm --filter web exec vitest run src/halaman/kelola/Saldo.test.tsx src/halaman/kelola/Rekap.test.tsx` | **7/7 lolos** (2 file; mencakup asersi `!ref` `A1:N14`/`A1:E2` dan nama sheet) |
| `pnpm -r typecheck` | exit 0 — 4 proyek (`packages/api`, `packages/wajah`, `apps/wajah`, `apps/web`) |
| `pnpm --filter web exec eslint src/halaman/kelola/Saldo.tsx --max-warnings 0` | exit 0 |
| `pnpm --filter web exec vitest run` (suite penuh) | **378/379**; 1 gagal di `src/halaman/Pengajuan.test.tsx` → terbukti pra-ada (§5) |

Kriteria selesai rencana: URL xlsx hilang + provenance registry ✓; satu major TS ✓
(keempat workspace `^5.6.3`); uji ekspor + typecheck hijau ✓.
Satu sel belum dicentang: `plans/README.md` — direktori `plans/` berstatus untracked
(`?? plans/` di repo utama) dan tidak ada di worktree, jadi tidak dapat dikomit di
cabang ini; pembaruan indeks diserahkan ke pemilik/penelaah (sesuai klausul rencana).

## 3. Uji ekspor rinci (STOP condition 1: perubahan byte)

- Kedua file uji mem-mock `writeFile`/`book_append_sheet` di atas modul `xlsx` asli,
  jadi perilaku `json_to_sheet`/`book_new` versi 0.18.5 benar-benar dieksekusi.
- Seluruh asersi struktur (3 sheet `Ringkasan`/`Riwayat`/`Keterangan` dan
  `Ringkasan`/`Harian`/`Keterangan`, `!ref` persis) lolos → tidak ada diff konten;
  tidak ada re-baseline yang dilakukan.
- Pemakaian xlsx di luar cakupan uji (`UangMakan.tsx`: `json_to_sheet` + `writeFile`
  pola sama) memakai API identik; tidak disentuh.

## 4. Self-review

- Benar: hanya 2 file termodifikasi, keduanya dalam cakupan; tanpa perubahan sumber/bump lain.
- Kurang ideal (disadari): downgrade 0.20.3 → 0.18.5 adalah langkah mundur versi demi
  mendapatkan provenance registry — ini yang diperintahkan rencana (registry diutamakan),
  dan uji perilaku tidak mendeteksi regresi. Jika tim menghendaki 0.20.x persis,
  opsinya adalah vendoring `file:` + hash tercatat (rencana mengizinkan), tetapi itu
  mengorbankan cakupan Renovate.
- Tidak di-push / tidak ada PR, sesuai instruksi.

## 5. Temuan pra-ada A: 1 uji gagal di luar cakupan (tidak diperbaiki)

- `src/halaman/Pengajuan.test.tsx > "form ubah shift menampilkan konteks jadwal dan
  mengirim sekali setelah tinjau"` gagal 1/17 pada tree berubahan.
- Atribusi: berkas uji + `Pengajuan.tsx` **tidak mengandung** `xlsx`; lalu saya
  `git stash` perubahan + `pnpm install --frozen-lockfile` (baseline murni: xlsx CDN +
  TS 6.0.3) dan uji yang sama tetap gagal 1/17 → **pra-ada, tidak terkait 014**.
  Dugaan arah: sisa pekerjaan rencana 019 (pengajuan transaksi lanjutan) — pemilik
  modul menindaklanjuti, bukan bagian rencana ini (STOP condition 2 dihormati:
  tidak ada perbaikan sumber).

## 6. Temuan pra-ada B: `node_modules` hasil seed worktree rusak (environmental)

- `node_modules` bawaan worktree berisi `node_modules/@types/` (6 subdir, 5 kosong —
  `yargs`, `yargs-parser`, `istanbul-*` — + 1 salinan `@types/node` tak lengkap tanpa
  `package.json`/`index.d.ts`, semua bertanggal 15 Okt, sebelum worktree ada).
  Akibatnya `pnpm -r typecheck` gagal baseline dengan `TS2688` di `packages/api`
  (tsc meng-auto-include `@types` yang rusak saat walk-up).
- Diagnosis: `mv` 5 dir kosong ke `/tmp/opencode/junk-types/` lalu `rm -rf` seluruh
  `node_modules` + `pnpm install --frozen-lockfile` bersih (5,3 dtk via store) →
  `node_modules/@types/` tidak tercipta ulang dan `pnpm -r typecheck` exit 0.
  Artinya pnpm tidak pernah membuat dir tersebut — itu sampah proses seed, dan CI
  (instalasi bersih) tidak terpengaruh.
- Dampak ke repo utama: `node_modules/` di checkout utama kemungkinan membawa sampah
  yang sama (sumber hardlink). Bila pemilik menjalankan `pnpm -r typecheck` di sana
  dan melihat `TS2688`, solusinya `rm -rf node_modules apps/*/node_modules
  packages/*/node_modules && pnpm install --frozen-lockfile` — bukan perbaikan kode.

## 7. Concern / tindak lanjut yang disarankan (bukan bagian 014)

1. Perbaiki/flaki-kan uji Pengajuan yang gagal (§5) dalam rencana terpisah.
2. Pertimbangkan aturan lint/CI yang menolak dep URL (`https:` specifier) agar regresi
   seperti xlsx-CDN tertangkap otomatis (konsisten dengan kebijakan self-hosted ORT).
3. Perbarui baris status rencana ini di `plans/README.md` (di luar jangkauan komit cabang ini).
