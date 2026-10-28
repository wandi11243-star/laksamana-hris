# Pengajuan Transaksi Lanjutan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Selesaikan sisa P0 fitur Pengajuan & Transaksi (dialog kaya + refund HR, finalitas IZIN, kesadaran saldo di Beranda/Kotak) tanpa skema baru.

**Architecture:** Tiga task independen di `laksamana-hris` saja: `PengajuanKelola` (filter+dialog+refund), `Persetujuan` teks IZIN (frontend-only, backend sudah dua tahap), `Beranda`+`KotakKeputusan` (tampilkan data yang sudah ada di `shape()`/`ringkas()`). Backend `laksamana-api` read-only.

**Tech Stack:** React 19 + `useQueryAman` + `klien` + `Pilih`/`Dialog`/`StatusAsync`/`LencanaStatus` + Vitest. Pesan error via `pesanError(code)`.

**Spec:** `docs/audit-paritas-talenta-pengajuan-transaksi.html` §8.1 P0-4, P0-5 + §8.2 P1-4 (subset frontend-only).

## Global Constraints

- Bahasa UI Indonesia persis; cocokkan `error.code` bukan string (`already_decided`, `version_conflict`, `saldo_kurang` dengan `details.sisa/butuh`).
- Satu repo tulis: `laksamana-hris`; `laksamana-api` read-only. Tanpa migrasi, tanpa ubah kontrak.
- Ikuti pola: `StatusAsync`+`cobaLagi`, `Pilih` filter, `Dialog` tengah 36rem + `useTanyaBuang`, `Table hidden md:block + ul md:hidden`.
- YAGNI: tanpa bulk massal, policy builder, half-day/hourly, auto-approve/cutoff, delegasi, timeline, team calendar, export baru di luar Saldo.
- Perintah cek: `pnpm --filter web exec tsc --noEmit -p tsconfig.json`, `eslint <files> --max-warnings 0`, `vitest run <file>`.
- Gaya commit repo: `feat(kelola): ...`, `fix(pengajuan): ...`.

## Review Focus

- Batal pasca-approve hanya HR, konfirmasi menyebut refund + hapus sel; kru tidak melihat tombol itu.
- Tolak wajib nota; putus-sendiri tetap 403 dari server, UI cegah dini bila `user_id===me`.
- Teks IZIN konsisten dua tahap di semua layar; tidak ada klaim "langsung final".
- Beranda tidak crash saat `balances/me` 403/gagal; empty dibedakan dari error.

---

### Task 3: PengajuanKelola kaya + refund HR

**Files:**
- Modify: `apps/web/src/halaman/kelola/PengajuanKelola.tsx`
- Test: `apps/web/src/halaman/kelola/PengajuanKelola.test.tsx` (buat bila belum ada; bila ada, perluas)

**Interfaces:**
- Consumes: `klien.get<Pengajuan[]>(/hris/requests?status=&jenis=)`, `klien.del(/hris/requests/{id})`, `shape()` fields `hari,head_oleh,head_nota,hrd_oleh,hrd_nota,berubah,user_id`.
- Produces: filter jenis + cari client, dialog kaya, tombol Batal/Refund HR.

- [ ] **Step 1: Write the failing test**

```tsx
it('menampilkan hari dan pemutus di dialog', async () => { /* render, klik Putuskan, expect head_oleh terlihat */ });
it('HR melihat tombol batal dengan konfirmasi refund', async () => { /* mock DELETE, klik Batal, expect confirm refund + hapus sel */ });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx`
Expected: FAIL (dialog miskin, tombol batal tak ada)

- [ ] **Step 3: Implement `PengajuanKelola.tsx`**

Filter `Pilih` jenis (Semua/CUTI/PH/IZIN, server `?status=&jenis=`), cari nama/alasan client + debounce 300ms, dialog tampilkan `hari,head_oleh/head_nota,hrd_oleh/hrd_nota,berubah,user_id` + `ada_lampiran` unduh, tombol `Batalkan` (DELETE, confirm ala kunci Rekap sebut refund+hapus sel; sukses refetch; 409/422 tampilkan pesan server), cegah putus-sendiri di UI bila tahu `me` (tetap andalkan 403 server).

- [ ] **Step 4: Run tests + typecheck + lint**

Run: `pnpm --filter web exec vitest run src/halaman/kelola/PengajuanKelola.test.tsx`, `tsc --noEmit`, `eslint`
Expected: PASS, 0 warnings

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/halaman/kelola/PengajuanKelola.tsx apps/web/src/halaman/kelola/PengajuanKelola.test.tsx
git commit -m "feat(kelola): dialog pengajuan kaya dan refund HR"
```

### Task 4: Selaraskan finalitas IZIN

**Files:**
- Modify: `apps/web/src/halaman/Persetujuan.tsx` (teks baris 175)
- Test: perbarui/buat `apps/web/src/halaman/Persetujuan.test.tsx` (assert IZIN dua tahap)

**Interfaces:**
- Consumes: backend `decideLocked` dua tahap untuk semua jenis (CUTI/PH/IZIN).
- Produces: teks konsisten + test.

- [ ] **Step 1: Write the failing test**

```tsx
it('menjelaskan IZIN dua tahap', async () => { /* expect /Menunggu HRD/ terlihat, tidak ada klaim langsung final */ });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run src/halaman/Persetujuan.test.tsx`
Expected: FAIL (teks lama "langsung final")

- [ ] **Step 3: Implement text fix**

Ubah teks IZIN menjadi dua tahap (kepala → HRD), samakan dengan CUTI/PH. Tanpa ubah logika putus. Perbarui komentar bila ada.

- [ ] **Step 4: Run tests + typecheck + lint**

Run: vitest + tsc + eslint seperti Task 3
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/halaman/Persetujuan.tsx apps/web/src/halaman/Persetujuan.test.tsx
git commit -m "fix(pengajuan): selaraskan finalitas IZIN dua tahap"
```

### Task 5: Kesadaran saldo di Beranda + Kotak

**Files:**
- Modify: `apps/web/src/halaman/kelola/Beranda.tsx`, `apps/web/src/halaman/kelola/KotakKeputusan.tsx` (panel pengajuan tampilkan hari/head_oleh)
- Test: `apps/web/src/halaman/kelola/Beranda.test.tsx` (kartu saldo), perluas `KotakKeputusan.test.tsx` bila ada

**Interfaces:**
- Consumes: `klien.get<SaldoMe>(/hris/balances/me)`, `shape()` yang sudah dimuat di Kotak (tanpa fetch tambahan).
- Produces: kartu "Saldo perlu perhatian" + link, panel kaya tanpa N+1.

- [ ] **Step 1: Write the failing test**

```tsx
it('menampilkan PH hangus ≤14 hari dengan link ke saldo', async () => { /* mock balances/me, expect link /kelola/saldo */ });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web exec vitest run src/halaman/kelola/Beranda.test.tsx`
Expected: FAIL (kartu tak ada)

- [ ] **Step 3: Implement**

Beranda: query `balances/me`, hitung `hangus ≤14 hari` via logika sama dengan `saldo-helpers`, tampilkan kartu (tak block bila gagal/403), link ke `/kelola/saldo` + riwayat. Kotak `PanelPengajuan`: tampilkan `hari` + `head_oleh/head_nota` yang sudah ada di `Pengajuan` (tanpa fetch saldo per baris).

- [ ] **Step 4: Run tests + typecheck + lint**

Run: vitest + tsc + eslint
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/halaman/kelola/Beranda.tsx apps/web/src/halaman/kelola/KotakKeputusan.tsx apps/web/src/halaman/kelola/Beranda.test.tsx
git commit -m "feat(kelola): kesadaran saldo di beranda dan kotak"
```

## Self-Review

- P0-4 → Task 3 (dialog kaya + refund, filter jenis/cari); P0-5 → Task 4 (IZIN dua tahap, tanpa ubah backend); P1-4 subset → Task 5 (kartu saldo + panel kaya, tanpa N+1 saldo per baris, tanpa sort `diajukan_at` yang butuh backend).
- Tipe konsisten: `Pengajuan`, `SaldoMe`, `MutasiItem` dari `@laksamana/api`; tidak ada tipe lokal duplikat.
- Proporsi: tiap task 1-3 file, tes menyertai, tanpa logika lintas-task yang disembunyikan.
