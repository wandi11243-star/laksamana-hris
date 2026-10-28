# Report 003: kirim token `berubah` saat putus dan batal

STATUS: COMPLETE

## STEPS

- Step 1 (tiga POST decision kirim `berubah`) — done. `PengajuanKelola.putuskan` (`dipilih.berubah`), `PanelPengajuan.putuskan` (`item.berubah`), `LembarMinta.putuskan` (prop `berubah` baru dari `data.pengajuan.find(...)`, spread kondisional). Verifikasi: `pnpm --filter web exec tsc --noEmit -p tsconfig.json` → exit 0 (dijalankan dua kali: sesudah edit prod dan sesudah edit tes; keduanya exit 0, tanpa output).
- Step 2 (batal kirim `berubah`) — done. `klien.del` di `packages/api/src/client.ts:80` hanya menerima `path: string` (tanpa badan), jadi token dikirim sebagai param kueri: `` `/hris/requests/${dipilih.id}?berubah=${dipilih.berubah}` `` + komentar Indonesia di kode. Verifikasi: typecheck exit 0 (sama seperti di atas).
- Step 3 (tes) — done.
  - Fokus: `vitest run src/halaman/kelola/PengajuanKelola.test.tsx src/halaman/kelola/KotakKeputusan.test.tsx src/halaman/Persetujuan.test.tsx` → Test Files 3 passed, Tests 23 passed (23).
  - Penuh: `vitest run` → Test Files 76 passed, Tests 397 passed (397), 0 failed.
  - Lint: `eslint <6 berkas tersentuh> --max-warnings 0` → exit 0.

STOPPED BECAUSE: — (tidak berhenti; tidak ada kondisi STOP yang terpicu; kutipan kode di rencana cocok dengan isi berkas — tidak ada drift.)

## FILES CHANGED (komit `cd985f1` di `advisor/003-berubah-token`, tidak push)

- `apps/web/src/halaman/kelola/PengajuanKelola.tsx` — POST decision + `berubah`; `batalkan()` via `?berubah=`.
- `apps/web/src/halaman/kelola/KotakKeputusan.tsx` — `PanelPengajuan` POST decision + `berubah`.
- `apps/web/src/halaman/Persetujuan.tsx` — `LembarMinta` prop `berubah` baru + POST decision.
- `apps/web/src/halaman/kelola/PengajuanKelola.test.tsx` — ekspektasi cancel `?berubah=1`; tes baru payload `berubah: 1`; tes baru konflik 409 → "Sudah diputus" + refetch (3 panggilan `klien.get`).
- `apps/web/src/halaman/kelola/KotakKeputusan.test.tsx` — ekspektasi payload + `berubah: 1`; tes baru konflik 409 → "Pengajuan ini sudah diputus".
- `apps/web/src/halaman/Persetujuan.test.tsx` — ekspektasi payload `berubah: 1`; tes baru konflik 409 (pesan generik, lembar tetap terbuka — perilaku lama disengaja dipertahankan).

## NOTES

- Perkakas JS awalnya gagal (`tsc` not found — `.bin` worktree kosong); dijalankan `pnpm install --frozen-lockfile --prefer-offline` di worktree sesuai instruksi rencana, berhasil.
- Penanganan `berubah` sebagai kueri pada DELETE belum terverifikasi di sisi server (repo ini hanya frontend; tidak ada backend untuk diuji). Param kueri asing umumnya diabaikan server, jadi worst case batal berperilaku seperti sebelumnya. Perlu konfirmasi kontrak dengan pemilik backend bila server harus menolak 409 saat basi.
- `LembarMinta` sebelumnya hanya menerima `id`; diambil `berubah` dari daftar yang sudah dimuat (`data.pengajuan.find(...)`) agar tidak menambah fetch. Spread kondisional dipakai supaya kunci hilang bila tak diketahui (JSON juga akan membuang `undefined`).
- Observasi tanpa perubahan (di luar cakupan): batal sisi kru di `apps/web/src/halaman/pengajuan/DaftarPengajuan.tsx:102` (`klien.del` tanpa token) punya celah yang sama; konvensi POST-cancel dengan `berubah` di badan sudah ada di `Profil.tsx:524`.
- `plans/README.md` tidak disentuh sesuai override. Tidak push/merge.
