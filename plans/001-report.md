# Laporan Plan 001: Quarantine or fix the one red ubah-shift test

- **Status**: SELESAI (semua kriteria done terpenuhi, tanpa skip)
- **Cabang worktree**: `advisor/001-red-test-gate` di `/tmp/opencode/hris-001`
- **Komit**: `93ac48d` — `test(pengajuan): perbaiki ekspektasi tanggal_kerja ubah-shift yang basi`
- **Drift check**: `git diff --stat 9d59e3d..HEAD -- apps/web/src/halaman/Pengajuan.test.tsx` kosong sebelum mulai — tidak ada drift, lanjut sesuai rencana.

## Yang dikerjakan

Satu-satunya perubahan: `apps/web/src/halaman/Pengajuan.test.tsx` (3 baris tambah, 1 baris ubah).
Tes `form ubah shift menampilkan konteks jadwal dan mengirim sekali setelah tinjau`
mengklik tombol hari pertama strip "Tanggal 14 hari" (yaitu hari ini) lalu
meng-assert payload `tanggal_kerja: '2026-10-26'` yang di-hard-code. Tanggal itu
sudah basi — hari ini 2026-10-28 — sehingga komponen yang benar justru menggagalkan
tes. Perbaikan: hitung ISO tanggal hari-ini (waktu lokal, sama seperti
`tanggalIso` di `FormUbahShift.tsx`) ke variabel `hariIniIso` dan pakai di
`toMatchObject`. Tidak ada komponen produksi yang disentuh; tidak ada `it.skip`.

## Diagnosis (mock vs komponen)

Pihak yang basi adalah **tes/mock, bukan komponen**. `FormUbahShift.tsx:38-43`
membangun strip 14 hari dari `new Date()` hari-ini dan `kirim` (`:89`) mengirim
`tanggal_kerja: tanggal` apa adanya — benar. Mock `/hris/tim/roster` di tes
mengabaikan parameter query dan selalu mengembalikan roster `2026-10-26`,
sehingga assertion tampilan tetap lolos untuk tanggal berapa pun, sementara
assertion payload memakai tanggal tulisan-tangan dari hari penulisan tes.
Klasifikasi sesuai rencana: date/fixture drift.

## Tes (RED → GREEN)

RED (sebelum perbaikan):

- Perintah: `pnpm --filter web exec vitest run src/halaman/Pengajuan.test.tsx` (dari `/tmp/opencode/hris-001`)
- Hasil: `Test Files 1 failed (1)`, `Tests 1 failed | 16 passed (17)`
- Diff: `expected { tanggal_kerja: '2026-10-28', …(3) } to match object { tanggal_kerja: '2026-10-26', …(2) }` di `Pengajuan.test.tsx:161`

GREEN (sesudah perbaikan):

- Fokus: `pnpm --filter web exec vitest run src/halaman/Pengajuan.test.tsx` → `Test Files 1 passed (1)`, `Tests 17 passed (17)`
- Penuh: `pnpm --filter web exec vitest run` → `Tests 379 passed (379)`, 0 failed
- Typecheck: `pnpm --filter web exec tsc --noEmit -p tsconfig.json` → exit 0
- Lint: `pnpm --filter web exec eslint src/halaman/Pengajuan.test.tsx --max-warnings 0` → exit 0
  (catatan: perintah lint di rencana memakai path `apps/web/...`, yang gagal karena
  `--filter web` sudah cd ke `apps/web`; path relatif `src/...` yang benar dipakai)
- Cakupan: `git status` hanya menunjukkan `M apps/web/src/halaman/Pengajuan.test.tsx` sebelum komit; tidak ada file di luar scope tersentuh.

Catatan lingkungan: `vitest` tidak ditemukan pada percobaan pertama
(`node_modules` hardlink tidak lengkap), jadi dijalankan
`pnpm install --frozen-lockfile --prefer-offline` **di dalam worktree saja**
(+1m20s) lalu semua perintah lolos. Tidak ada perubahan lockfile yang terkomit
(`git status` bersih kecuali file tes).

## Berkas yang diubah

- `apps/web/src/halaman/Pengajuan.test.tsx` — tambah `kini`/`hariIniIso` (+2 baris), assertion `tanggal_kerja` memakai `hariIniIso`.

## Self-review

- Diff dibaca ulang setelah komit (`git show HEAD`): hanya 3+/1- di satu file tes, sesuai scope rencana.
- Tes memakai nama Indonesia yang sudah ada; variabel baru `hariIniIso` mengikuti konvensi Indonesia repo.
- Pendekatan tanggal-dinamis berarti tes tidak akan basi lagi besok (tidak seperti sekadar mengganti `26` → `28`).
- Tidak ada perilaku produksi berubah: komponen, payload, dan `idempotency_key` tidak disentuh.
- Tidak push, tidak merge ke main, sesuai Git workflow rencana.

## Concern

1. **Mock roster mengabaikan tanggal query** (selalu mengembalikan `2026-10-26`
   untuk `dari`/`sampai` apa pun). Tidak masalah hari ini karena tidak ada
   assertion tampilan yang memeriksa tanggal, tetapi kerapuhan serupa bisa
   muncul lagi — mock yang menggemakan tanggal yang diminta akan lebih setia.
   Di luar effort-S rencana ini, jadi dibiarkan; calon follow-up kecil.
2. **`plans/README.md` tidak ada di worktree** (`ls plans/` gagal; hanya ada
   `plans/001-red-test-gate.md` di checkout main). Baris status indeks tidak
   saya ubah — checkout main dilarang disentuh kecuali laporan ini; pemelihara
   indeks (reviewer/sesi induk) diminta memperbarui sendiri.
