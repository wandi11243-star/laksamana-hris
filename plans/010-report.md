STATUS: COMPLETE
STEPS:
- Step 1 (close-reset effects): done. PengajuanKelola: added `dipilih === null → setNota('')` effect + named `tutup` (clears nota/salah) used as the dirty-guard close. Saldo: added `!dialog → reset user/jenisAdjust/delta/catatan/salah` effect. `tsc --noEmit` exit 0.
- Step 2 (width unification): done. PengajuanKelola confirm + Rekap lock dialogs 34rem → 36rem with canonical-token comments; Saldo already 36rem, untouched. Focused vitest: 13 passed (11 existing + 2 new).
- Step 3 (tests): done. New tests: PengajuanKelola "tutup membuang draf" (no page-leaked salah, guard silent on fresh open) + Saldo "tutup membuang draf" (reopen shows clean form, no stale alert). Full suite 399 passed, 0 failed; eslint 5 touched files exit 0; `grep -rn 34rem apps/web/src/halaman/kelola` empty.
STOPPED BECAUSE: n/a
FILES CHANGED:
- apps/web/src/halaman/kelola/PengajuanKelola.tsx (close-reset effect + tutup; confirm 34rem → 36rem)
- apps/web/src/halaman/kelola/Saldo.tsx (dialog-close reset effect; width already 36rem)
- apps/web/src/halaman/kelola/Rekap.tsx (lock dialog 34rem → 36rem)
- apps/web/src/halaman/kelola/PengajuanKelola.test.tsx (1 new test)
- apps/web/src/halaman/kelola/Saldo.test.tsx (1 new test)
NOTES:
- Deviation from plan letter (reconciled drift): the `salah`/`ok` exemption. `salah` in PengajuanKelola doubles as the page notice after a stale decision closes the dialog ("Sudah diputus...", pinned by existing test + plan 003), and `ok` in Saldo is set alongside simpan's own close ("Saldo disesuaikan."). A blanket `null → clear` effect would wipe both. So: effects clear only pure draft state (nota in PengajuanKelola; inputs+salah in Saldo), user dismissals clear dialog-local salah via `tutup`, and ok survives close (already cleared on next open). Recorded in code comments.
- Saldo input choice: match siblings = clear all on close (user, delta, catatan, salah; jenisAdjust back to CUTI). `ok` exempted per above.
- LembarBawah equivalence: not equivalent — `pusat ukuran=ringkas` renders a phone bottom sheet with drag gesture and always adds a header X close path, vs current centered-on-all-viewports raw Dialog with tombolTutup=false + explicit Batal/Kembali. Kept raw Dialog + 36rem with "why" comments, per plan fallback.
- Tooling: worktree node_modules lacked .bin; ran `pnpm install --frozen-lockfile --prefer-offline` in worktree (per brief) before testing.
- Commit `8913c48 refactor(kelola): reset dialog draft on close, unify width to 36rem` on advisor/010-dialog-hygiene; not pushed. plans/README.md untouched per override.
