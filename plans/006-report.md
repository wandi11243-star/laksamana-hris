STATUS: COMPLETE
STEPS:
- Step 1 (hitunganHangus satu ambang): done — `hitunganHangus(baris, ambang=14, kini?)` di `saldo-helpers.ts` menurunkan `daftar`+`terdekat` dari filter WIB yang sama; dipakai badge (`lencanaHangus`), label, dan `barisRingkasanSaldo` (ganti `hangus_dekat.length` mentah); baris Keterangan `hangus_dekat` mencatat aturan 14 hari + himpunan tunggal. Helper test baru membuktikan kasus dekat/jauh/lewat: mentah `kedaluwarsaTerdekat` = tanggal lewat, tersaring = tanggal dekat.
- Step 2 (selBersih): done — `selBersih` mengawali `= + - @ tab CR LF` dengan kutip satu (prefix, tidak pernah hapus); dipakai semua sel string `barisRingkasanSaldo`/`barisRiwayatSaldo`. Test hostile `=HYPERLINK("http://x","klik")` → `'=HYPERLINK...` lolos; teks normal dan string kosong tidak berubah.
- Step 3 (identitas + lingkup): done — `barisRiwayatSaldo(mutasi, pemilik?)` menulis kolom `user_id`/`nama` (pemilik dari `riwayatQ.data`, fallback `riwayatUser`); sheet `Riwayat-<user>` (dipotong 31 karakter) dan file `saldo-<tgl>-<user>.xlsx` saat user dipilih, default `Riwayat`/`saldo-<tgl>.xlsx` (atau `saldo-sebagian-...` saat terpotong) tetap. Test ekspor menegaskan sel identitas + nama lingkup + nama file.
- Verifikasi: fokus `vitest run saldo-helpers.test.ts Saldo.test.tsx` → 2 file, 19 tes lolos; `tsc --noEmit` → exit 0; `eslint <4 file tersentuh> --max-warnings 0` → exit 0; full suite → 389 lolos / 1 gagal yang TERBUKTI pra-ada (lihat NOTES); `grep json_to_sheet` → 3 situs di `Saldo.tsx` semuanya lewat sanitizer (Keterangan statis tanpa input user).
STOPPED BECAUSE: (tidak STOP — tidak ada kondisi STOP terpicu; sanitasi prefix tidak merusak karakter legitimate; drift hanya pergeseran kecil yang direkonsiliasi: `kini?` opsional di helper, fallback pemilik dari `riwayatUser`)
FILES CHANGED:
- apps/web/src/halaman/kelola/saldo-helpers.ts (selBersih, hitunganHangus, ringkasan tersaring+sanitasi, riwayat identitas+sanitasi)
- apps/web/src/halaman/kelola/Saldo.tsx (impor hitunganHangus, lencana dari himpunan tunggal, ekspor pemilik/nama sheet/file lingkup, Keterangan aturan 14 hari)
- apps/web/src/halaman/kelola/saldo-helpers.test.ts (4 tes baru: himpunan tunggal, selBersih, sanitasi ringkasan/riwayat, identitas pemilik)
- apps/web/src/halaman/kelola/Saldo.test.tsx (2 tes baru: ekspor lingkup satu user + nama file daftar penuh; perbaiki 1 baris tes yang tertimpa lalu dikembalikan)
NOTES:
- Full suite: `src/halaman/Pengajuan.test.tsx > form ubah shift...` gagal 1/390 — diverifikasi pra-ada via `git stash` (gagal juga di base bersih `2b265ea`), tidak terkait saldo.
- `pnpm install --frozen-lockfile --prefer-offline` dijalankan sekali di worktree (node_modules belum ada); tidak ada push (sesuai rencana).
- Commit `54357d0` di branch `advisor/006-export-hardening`, gaya `fix(kelola): ...`.
- Berkas `plans/README.md` TIDAK disentuh (override reviewer).
