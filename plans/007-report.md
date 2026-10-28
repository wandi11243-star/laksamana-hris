# 007 Report: Inbox honesty (self-decision guard, sort-label truthfulness)

STATUS: COMPLETE

## STEPS

- Step 1 (self-decision guard in `PanelPengajuan`): done. `PanelPengajuan` now fetches `/hris/me/today` via the same `useQueryAman(['today'])` pattern as `PengajuanKelola`, computes `milikSendiri`, disables Setujui/Tolak through a new `terkunci` prop on `FormPutusan`, and shows the identical note text ("Pengajuan sendiri tidak bisa diputus sendiri. Minta kepala divisimu atau HR yang memutus."). 403 path untouched. Verification: `tsc --noEmit` exit 0.
- Step 2 (honest sort labeling): done. New `catatanUrut(tab)` export in `lib/keputusan.ts`; header now renders "Diurutkan per tanggal mulai cuti." on the leave tab, "Diurutkan per waktu masing-masing antrean; cuti per tanggal mulai cuti." on Semua, and keeps "Yang paling lama menunggu ada di atas." elsewhere. No sort-key change; `berubah` not used as a clock. Stale "oldest first" comments in `keputusan.ts` and `KotakKeputusan.tsx` corrected. Verification: focused suite green.
- Step 3 (tests): done. Two new cases: own-request lock (disabled buttons + note + no POST) and honest-label copy (leave tab + Semua tab). Verification: focused 11/11 pass; full suite 399 passed, 0 failed; `tsc` exit 0; `eslint --max-warnings 0` on all 3 touched files exit 0.

STOPPED BECAUSE: n/a (no STOP triggered). Checked `packages/api/src/types.ts` (`Pengajuan` carries `user_id` + `berubah`, no `diajukan_at`) and `generated.ts` (`/api/v1/hris/requests` uses generic `Success` schema, no submit-time field); only koreksi/ubah/profil have `diajukan_at`.

## FILES CHANGED

- `apps/web/src/halaman/kelola/KotakKeputusan.tsx` (import `TodayResponse` + `catatanUrut`; `FormPutusan` gains optional `terkunci`; `PanelPengajuan` gains today lookup, `milikSendiri` note + lock; header uses `catatanUrut(tab)`)
- `apps/web/src/lib/keputusan.ts` (new `catatanUrut()` export; honest sort comment)
- `apps/web/src/halaman/kelola/KotakKeputusan.test.tsx` (`pasang()` mocks `/hris/me/today` with configurable `saya`; 2 new tests)

Committed as `6b7c0f1 fix(kelola): kunci putus-sendiri di inbox dan label urut cuti jujur` on branch `advisor/007-inbox-honesty`. Not pushed (per plan).

## NOTES

- One test-expectation fix during work: the inbox header always shows the total count (`kotak.semua.length`), so the leave-tab copy reads "3 menunggu keputusan HR. Diurutkan per tanggal mulai cuti.", not "1 ...". Test asserts the exact full string.
- `pnpm install --frozen-lockfile --prefer-offline` was run once in the worktree because `vitest` was missing before any test run; no source impact.
- Judgment call: the Semua-tab copy names both keys ("per waktu masing-masing antrean; cuti per tanggal mulai cuti") since the mixed list still sorts leave items by start date; leaving the old "paling lama menunggu" claim there would have kept the lie the plan targets.
