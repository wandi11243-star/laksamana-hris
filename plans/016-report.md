STATUS: COMPLETE
STEPS:
- Step 0 (merge advisor/015-render-weight): done. Only Saldo.test.tsx conflicted (as expected); resolved by union — kept HEAD's 2 tests (isi sel ekspor, tutup-buang-draf) plus incoming 6 tests, added missing `});` to close HEAD's last test. Verification: `vitest run src/halaman/kelola/Saldo.test.tsx` → 13 passed. Committed as merge 535e850.
- Step 1 (locate 5 branches): done. All confirmed present (line numbers shifted by the merge; no STOP triggered):
  1. putuskan conflict → PengajuanKelola.tsx:139-144 (`version_conflict`/`already_decided` → 'Sudah diputus. Daftar dimuat ulang.')
  2. batalkan catch → PengajuanKelola.tsx:164-167 (409/422/403/404 → pesanError server text, confirm closes, dialog stays)
  3. crew batal catch → DaftarPengajuan.tsx:98-109 (`salahBatal`; render at :140)
  4. adjust overdraft → Saldo.tsx:243-245 (`saldo_kurang` → 'Saldo tidak cukup: sisa X, butuh Y.')
  5. loader honesty → Saldo.tsx:295-303 (per-user gagal warning) + :305-316 (overview error state, never zero rows)
- Step 2 (write 5 failure tests): done. Each new test passed on first run against unchanged behavior (one failed first for a test-timing reason — getByRole ran while the confirm modal still hid the main dialog via aria-hidden; fixed by awaiting the server text first — not a behavior bug):
  1. PengajuanKelola.test.tsx 'putusan yang sudah diputus menutup dialog…' — galat('already_decided', 409) → exact 'Sudah diputus. Daftar dimuat ulang.', dialog closed, refetch (klien.get ×3). (`version_conflict` was already covered by an existing test.)
  2. PengajuanKelola.test.tsx 'batal HR yang ditolak server…' — galat('forbidden', 'Hanya HRD yang boleh membatalkan.', 403) → exact server text, confirm closed, main dialog still open.
  3. NEW DaftarPengajuan.test.tsx 'batal kru yang ditolak server…' — batal via confirm=true, del rejects 403 → role=alert exact server text, row heading still present.
  4. Saldo.test.tsx 'adjust yang overdraft…' — coded 422 body {code saldo_kurang, details {sisa:2, butuh:5}} → exact 'Saldo tidak cukup: sisa 2, butuh 5.', dialog stays open.
  5. Saldo.test.tsx 'daftar yang gagal dimuat…' — roster [] + bulk /hris/balances 500 → exact 'Gagal memuat saldo.', no 'Belum ada saldo yang tercatat.', zero 'Lihat riwayat' buttons.
  Verification: focused runs — PengajuanKelola 10/10, DaftarPengajuan 1/1, Saldo 15/15, all green.
- Step 3 (full gate): done. `vitest run` → 77 files / 418 tests, 0 failed. `tsc --noEmit` → exit 0. `eslint <3 touched files> --max-warnings 0` → exit 0.
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/halaman/kelola/PengajuanKelola.test.tsx (+2 tests)
- apps/web/src/halaman/kelola/Saldo.test.tsx (mount: +adjustGalat/daftarGagal options, adjust branch moved before the shadowing /hris/balances prefix match; +2 tests)
- apps/web/src/halaman/pengajuan/DaftarPengajuan.test.tsx (new, 1 test)
NOTES:
- Deviation (test-only, behavior untouched): tests 4–5 could not use galat() because Saldo.test.tsx mocks at fetch level — an ApiError instance cannot travel through fetch. Used the equivalent coded error JSON bodies (saldo_kurang 422 + details; unknown 500), which klien parses into the identical ApiError shape. Tests 1–3 use galat() exactly as planned.
- Pre-existing dead branch fixed as test-harness necessity: in Saldo.test.tsx's fetch mock, `url.includes('/hris/balances')` shadowed the `/hris/balances/adjust` branch below it (adjust always returned success). Reordered adjust-first; no production code touched.
- Test 5 overlaps the merged plan-015 test 'menyembunyikan baris yang gagal dimuat…' (per-user gagal warning) by design: mine pins the distinct bulk-overview rejection path (daftarQ.isError → honest error instead of an empty 'Belum ada saldo yang tercatat.' table), so both failure granularities are pinned.
- No STOP condition met: no new test failed on current behavior, all cited files existed, merge conflicts limited to Saldo.test.tsx.
- Committed on advisor/016-danger-paths as c851105 (merge 535e850 below it). Did not push, merge to main, or touch plans/README.md.
