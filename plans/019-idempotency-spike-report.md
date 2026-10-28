# Spike 019 — Idempotency for CUTI/PH/IZIN requests (design)

Investigation-only spike. No production code modified. Backend
(`laksamana-api`) read-only; backend work needs separate owner sign-off.

## 1. Asymmetry confirmed

Frontend sends `idempotency_key: kunciBaru()` on koreksi and ubah-shift, but
NOT on CUTI/PH/IZIN. Backend accepts-and-replays the key on the former, and
silently ignores it on `POST /hris/requests`.

### Endpoint × key-support matrix

| Endpoint | Frontend sends key? | Backend accepts key? | Replay / conflict |
|---|---|---|---|
| `POST /hris/tim/koreksi-absen` | Yes — `FormKoreksi.tsx:89` (`kunciBaru()` per `kirim()`) | Yes — `HrisTimController::storeKoreksi` (`'idempotency_key' => required,max:64`), `HrisKoreksiAbsenService::ajukan` (same key+payload → old row `200` + `dibuat:false`; different → `409 idempotency_bentrok`) | 200 replay / 409 |
| `POST /hris/tim/ubah-shift` | Yes — `FormUbahShift.tsx:89` (same per-submit pattern) | Yes — `HrisTimController::storeUbah` (required,max:64), `HrisUbahShiftService::ajukan` (same semantics) | 200 replay / 409 |
| `POST /hris/me/profile-change-requests` | Yes — `Profil.tsx:305` (`useRef(kunciBaru())`, stable per dialog; rotated in `bukaUlang`) | Yes — `HrisProfilController` (`required,max:64`), `HrisProfilService` (same semantics) | 200 replay / 409 |
| `POST /hris/kelola/perubahan-profil/{id}/decision` | No (version `berubah` instead) | Optional — `HrisProfilController:130` (`nullable,max:64`) | version-based, no replay contract |
| `POST /hris/tim/ubah-shift/{id}/putuskan`, `.../koreksi-absen/{id}/putuskan`, `POST /hris/requests/{id}/decision` | No | No — `berubah` version concurrency only | n/a (out of scope) |
| **`POST /hris/requests` (CUTI/PH/IZIN)** | **No** — `FormIzinCuti.tsx:91-97` builds `PengajuanBody` with `jenis/dari/sampai?/alasan/lampiran?` only; `PengajuanBody` (`packages/api/src/types.ts:349-356`) has **no key field** | **No** — `HrisRequestController::store` validates only `jenis/dari/sampai/alasan/lampiran/lampiran_nama`; `HrisRequestService::create` never reads `idempotency_key`; `hris_pengajuan` table has **no `idempotency_key` column** (migration `2026_10_15_100000_create_hris_b2_tables.php:70-94`); zero `idempotency` hits in `HrisRequestService.php`. An extra key in the JSON body would be dropped by `$r->validate()` and ignored. OpenAPI agrees: `postApiV1HrisRequests` requestBody is `Record<string,never>`, responses are only `201/401/403/422` — no `200` replay, no `409` (vs documented replay+409 on the three keyed POSTs; docs `hris.md:355` vs `:559/:653/:688`) | **none — double submit = two rows** |

Supporting frontend evidence: `errors.ts:21` already maps `idempotency_bentrok`
→ `'Kunci ini sudah dipakai pengajuan lain. Pakai kunci baru.'`, so the 409
copy path exists and needs no new string. `kunciBaru()` lives in
`pengajuan/bersama.ts:17` (`crypto.randomUUID()` with `Date.now` fallback);
`Profil.tsx:80` carries a local duplicate of the same helper.

### Why the gap matters here more than elsewhere

`HrisRequestService::create` has **no overlap/active-request guard** (no
`sudah_menunggu` equivalent; grep finds only saldo/lampiran/31-day checks).
Koreksi/ubah-shift have one-active-per-(date[+direction]) gates that blunt a
double-tap even without a key; CUTI/PH/IZIN have nothing at file time (balance
is deducted at APPROVAL, not filing). A retried `POST /hris/requests` after a
dropped response therefore creates a genuine duplicate row today.

## 2. Recommended design (for the backend-owner proposal)

### Key scope: per-user, not global

`UNIQUE(user_id, idempotency_key)`, exactly like the three existing tables
(`2026_10_24_090000...:70`, `2026_10_26_090000...:60`,
`2026_10_23_090000...:70`). Rationale:

- A UUID is unguessable but not collision-proof across users in theory; a
  global unique key would turn another user's key reuse into *my* 409 (and leak
  the fact that a key exists). Per-user scope keeps failure domains isolated.
- It reuses the proven service pattern verbatim
  (`where(user_id,kunci)->lockForUpdate()` → payload compare → `200` / `409`
  → create), so review is a diff against `HrisKoreksiAbsenService:100-140`
  rather than a new mechanism.

### Payload-equality rule on replay

Same key + same canonical payload → return the old row with `200`
(`dibuat:false`, koreksi/ubah-shift convention). Same key + *different*
payload → `409 idempotency_bentrok`. Canonical payload for comparison:
`jenis, tgl_mulai, tgl_selesai, alasan` plus a hash of the attachment bytes
(NOT the base64 text — up to 14 MB per `store` validator; compare
`lampiran_path`/content hash stored at create time). Normalise `sampai`
defaulting (`sampai ?? dari`, and the swap in `create`) before comparing so a
replay with explicit `sampai == dari` still matches.

### UUID lifecycle

- One `crypto.randomUUID()` per dialog open (the `Profil.tsx:305` `useRef`
  pattern), NOT per `kirim()` tap. The current koreksi/ubah-shift pattern
  (fresh key inside `kirim()`) means a user-visible retry after a timeout
  mints a new key and defeats replay; the key must be stable across retries of
  the same intent and rotated only when the dialog reopens or the payload is
  deliberately edited after a 409.
- Reinstall / new device / new dialog resubmitting the same leave **is
  acceptable and documented**: a fresh key means the server cannot link it to
  the earlier row, so a duplicate can occur. This is inherent to client-generated
  keys with no server-side natural-key fallback, and matches the behaviour of
  the three shipped endpoints. Mitigation is the existing head/HR approval
  step, not the key. Do NOT attempt device-stable or payload-derived keys —
  they create false 409s (two genuinely separate same-week leaves) and are a
  non-goal.
- `max:64` validation stays (`required,string,max:64` on store), matching
  audit P1 and all three precedents.

### 409 Indonesian copy (draft — no new string needed)

Reuse the existing mapped message verbatim: code `idempotency_bentrok` →
`'Kunci ini sudah dipakai pengajuan lain. Pakai kunci baru.'`
(`errors.ts:21`). Frontend already renders it via `pesanError(e.code, …)` in
`FormIzinCuti.tsx:102`, so enablement is free once the backend can emit the
code. Server-side message (for API consumers): copy the koreksi wording —
`'Kunci ini sudah dipakai pengajuan lain. Pakai kunci baru.'` (409).

### Sequenced slices

1. **Slice A — frontend-behind-availability (safe before backend exists).**
   Add optional `idempotency_key?: string` to `PengajuanBody`
   (`types.ts:349-356`); generate a stable-per-dialog key in `FormIzinCuti`
   (lift `kunciBaru` usage to dialog scope, `useRef` pattern) and include it
   in the POST body. Behaviour today: unchanged — Laravel `validate()` drops
   unknown fields, so sending early is a no-op against the current backend.
   Gate nothing on feature detection; just send.
2. **Slice B — backend column + replay (owner sign-off, `laksamana-api`).**
   Migration: nullable-then-backfilled `idempotency_key string(64)` +
   `unique(user_id, idempotency_key)` on `hris_pengajuan`; `store` validator
   gains `required,max:64` (breaking change for old clients → coordinate with
   Slice A rollout or keep `nullable` + enforce-when-present during transition;
   recommend the latter, then tighten); `create()` gains the
   lock-compare-create transaction; OpenAPI/docs row `hris.md:355` updated to
   the replay/409 wording; `generated.ts` + `PengajuanBody` regenerated with
   the required key.
3. **Slice C — frontend enablement.** Make the key required in `PengajuanBody`,
   handle `200`-replay as success (`Terkirim` screen; note current `kirim()`
   treats any 2xx as success already, so only the 409 path needs UX: show the
   mapped message and mint a fresh key on the dialog so the next tap succeeds).
   Add the double-tap regression test (post twice with same key → one row).

### Race question

Two concurrent same-key POSTs: the `lockForUpdate()` + unique-index pattern
(first committer wins; the loser's insert hits the unique constraint) needs an
explicit `QueryException`-duplicate → re-read-and-compare handler in the
service, otherwise the loser gets a 500 instead of `200`/`409`. Koreksi/ubah
services share this edge — flag it in the backend proposal so all four get the
same handler rather than fixing it only for requests.

## 3. Non-goals (explicit)

- No batch/bulk idempotency (no `batch_id` semantics on the file path) until a
  bulk-approve feature exists — single-request keys only.
- No keys on decision/cancel endpoints (`berubah` versioning stays).
- No key expiry/GC, no device-stable keys, no server-generated keys.
- No changes to saldo-at-approval, FIFO ledger, or Jadwal cell writing.

## 4. Verification notes

- Read-only greps over `/home/dwipapap/Projek/laksamana/laksamana-api`
  (controllers, services, models, migrations, `docs/api/hris.md`); no backend
  file modified (`git status` in `laksamana-hris` shows only this report as
  untracked — verify before handing off).
- Frontend paths verified to exist as cited: `FormIzinCuti.tsx`,
  `FormKoreksi.tsx:89`, `FormUbahShift.tsx:89`, `bersama.ts:17`,
  `types.ts:349-356,957,965,1079,1174`, `errors.ts:21`,
  `generated.ts` ops `postApiV1HrisRequests` vs `postApiV1HrisTimUbahShift` /
  `postApiV1HrisTimKoreksiAbsen` / `postApiV1HrisMeProfileChangeRequests`.
- STOP condition (backend already supports the key) did NOT trigger: the key
  is accepted on three sibling endpoints but provably absent on
  `POST /hris/requests` (validator + service + table + OpenAPI all agree).
