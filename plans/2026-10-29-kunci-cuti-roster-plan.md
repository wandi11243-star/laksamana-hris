# Kunci Cuti di Roster Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sel cuti/izin di roster Kelola hanya bisa lahir dari pengajuan yang disetujui.

**Architecture:** Guard di `HrisRosterService::simpan()` menolak stamp manual dan penimpaan sel ber-approval (jalur approval tidak lewat `simpan()` sehingga otomatis aman); endpoint selisih baca-saja untuk data lama; UI filter di satu choke-point `data.shift`.

**Tech Stack:** Laravel 13 PHP 8.3+ Pest 4 (api); React Vite TS pnpm vitest (hris); Sanctum Bearer.

**Spec:** `laksamana-hris/plans/2026-10-29-kunci-cuti-roster-design.md` — dibaca bersama plan ini; executor membaca keduanya.

## Global Constraints

- Jangan hapus/migrasi data hidup; eksekusi hanya salinan lokal.
- `laksamana-office/` read-only.
- Envelope v1 `ApiResponse::ok/created/error`; error baru `{error:{code,message,details}}` dengan code `cuti_tak_bisa_manual` / `cuti_terkunci`.
- Himpunan terkunci: `{CUTI, IZIN, LAIN}` (kanonis API). OF bebas manual.
- Komentar Inggris, UI Indonesia.
- Backend cek: `php artisan test tests/Feature/Hris` saja. Frontend: `pnpm --filter web typecheck && pnpm --filter web lint && pnpm --filter web test` di `apps/web`.

## Review Focus

- Satu batch PUT berisi sel valid + sel cuti manual → seluruh simpan ditolak atomik, `details` daftar sel pelanggar; HR memperbaiki lalu simpan ulang. (Test di Task 1.)
- Tulis ulang sel dengan kode yang sama (idempoten, mis. OFF→OFF) → diizinkan, guard hanya picu bila kode berubah. (Test di Task 1.)
- Sel LAIN lama tanpa approval pendukung diubah ke shift kerja → diizinkan (jalur bersih-bersih), dan sel LAIN tak berpasangan muncul di laporan selisih. (Test di Task 1 + Task 2.)
- Stamp manual oleh HR admin (`module:hris,admin`) → tetap ditolak; hanya alur approval yang boleh menulis. (Test di Task 1.)
- Batas overlap inklusif: approval 1–3 Nov mendukung sel 3 Nov, sel 4 Nov tanpa overlap = selisih. (Test di Task 2.)

---

### Task 1: Backend — guard simpan roster

**Files:**
- Modify: `laksamana-api/app/Modules/Hris/Services/HrisRosterService.php` (loop validasi `simpan()` ±:133-151, setelah `$def` ketemu)
- Test: `laksamana-api/tests/Feature/Hris/RosterCutiGuardTest.php`

**Interfaces:**
- Consumes: validasi eksistensi/aktif/divisi yang sudah ada (:137-144); baca sel existing via `JadwalService::shiftRange`/`readAll`; cek approval via `HrisPengajuan` DISETUJUI overlap (`user_id`, `tgl_mulai`–`tgl_selesai` inklusif); sel OFF+catatan `PH %` = didukung PH.
- Produces: `HrisError('cuti_tak_bisa_manual', …, 422)` untuk tulis `t IN {CUTI,IZIN,LAIN}`; `HrisError('cuti_terkunci', …, 422)` untuk timpa sel ber-approval (dengan `details: [{u, tanggal, kode}]`); keduanya lolos bila kode tak berubah (idempoten).

- [ ] **Step 1: Write the failing test**

```php
public function test_stamp_cuti_manual_ditolak(): void
{
    $res = $this->putJson('/api/v1/hris/roster', ['isi' => [['u' => $this->uid, 'd' => '2026-11-04', 't' => 'CUTI']]]);
    $res->assertStatus(422)->assertJsonPath('error.code', 'cuti_tak_bisa_manual');
}
```

```php
public function test_timpa_sel_cuti_berapproval_ditolak(): void
{
    // buatkan approval CUTI 1-3 Nov via HrisRequestService, lalu timpa 2 Nov dengan PA
    $res = $this->putJson('/api/v1/hris/roster', ['isi' => [['u' => $this->uid, 'd' => '2026-11-02', 't' => 'PA']]]);
    $res->assertStatus(422)->assertJsonPath('error.code', 'cuti_terkunci');
}
```

```php
public function test_hr_admin_pun_ditolak_dan_tulis_ulang_sama_dibolehkan(): void
{
    // stamp IZIN sebagai admin → 422; tulis OFF→OFF → 200
}
```

```php
public function test_sel_lain_tanpa_approval_bisa_dibersihkan(): void
{
    // tulis LAIN manual → 422; ubah sel LAIN lama (tanpa approval) ke PA → 200
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test tests/Feature/Hris/RosterCutiGuardTest.php`
Expected: FAIL (guard belum ada; stamp lolos)

- [ ] **Step 3: Implement guard di `HrisRosterService::simpan()` loop validasi**

Setelah `$def` ketemu: (a) jika `$t` baru ∈ {CUTI,IZIN,LAIN} → throw; (b) jika kode berubah dan sel existing didukung approval berjalan (CUTI/IZIN, atau OFF+catatan PH dengan pengajuan DISETUJUI overlap) → throw dengan details. Ikut pola `HrisError` setempat.

- [ ] **Step 4: Run test to verify it passes**

Run: `php artisan test tests/Feature/Hris`
Expected: PASS (termasuk tes lama roster + request tidak merah)

- [ ] **Step 5: Commit**

```bash
git add app/Modules/Hris/Services/HrisRosterService.php tests/Feature/Hris/RosterCutiGuardTest.php
git commit -m "feat(hris): kunci stamp dan timpa sel cuti di roster"
```

### Task 2: Backend — endpoint selisih cuti

**Files:**
- Create: method `selisihCuti` di `laksamana-api/app/Modules/Hris/Http/V1/HrisRosterController.php` + route `GET roster/selisih-cuti` di `routes/v1.php` (gate HR, dekat route roster :222)
- Test: `laksamana-api/tests/Feature/Hris/RosterSelisihTest.php`

**Interfaces:**
- Consumes: guard Task 1 (tidak wajib — endpoint independen, baca-saja).
- Produces: `GET /api/v1/hris/roster/selisih-cuti?bulan=YYYY-MM&divisi=` → `{data: [{user_id, nama, tanggal: YYYY-MM-DD, kode_roster}]}`; sel CUTI/IZIN (dan OFF bercatatan `PH %`) tanpa pengajuan DISETUJUI overlap (inklusif).

- [ ] **Step 1: Write the failing test**

```php
public function test_selisih_mendeteksi_cuti_tanpa_pengajuan(): void
{
    // tulis langsung via JadwalService::saveCells (simulasi data lama): CUTI 4 Nov + CUTI 2 Nov berapproval
    $res = $this->getJson('/api/v1/hris/roster/selisih-cuti?bulan=2026-11&divisi=CS');
    $res->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.tanggal', '2026-11-04');
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test tests/Feature/Hris/RosterSelisihTest.php`
Expected: FAIL (404 route belum ada)

- [ ] **Step 3: Implement controller tipis (validasi bulan/divisi, query sel LEFT JOIN pengajuan DISETUJUI overlap, envelope ApiResponse)**

- [ ] **Step 4: Run tests**

Run: `php artisan test tests/Feature/Hris/RosterSelisihTest.php`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/Modules/Hris/Http/V1/HrisRosterController.php app/Modules/Hris/routes/v1.php tests/Feature/Hris/RosterSelisihTest.php
git commit -m "feat(hris): endpoint selisih cuti roster vs pengajuan"
```

### Task 3: Frontend — filter editor/palet + panel selisih

**Files:**
- Modify: `laksamana-hris/apps/web/src/halaman/kelola/Roster.tsx` (choke-point `data.shift` ±:141/156; legenda ±:842/851; panel Masalah ±:822-838; save ±:381-413)
- Modify: `laksamana-hris/apps/web/src/halaman/kelola/roster/GridRoster.tsx` (guard regex :160 → daftar eksplisit; `terapkanIsi` :505), `salin.ts` (:9)
- Test: `laksamana-hris/apps/web/src/halaman/kelola/Roster.test.tsx` (tambah kasus)

**Interfaces:**
- Consumes: `GET /hris/roster/selisih-cuti?bulan=&divisi=` → `{data: [{user_id, nama, tanggal, kode_roster}]}` dari Task 2 (bangun dengan bentuk ini; bila endpoint belum ada, panel tunjukkan status kosong normal — jangan mock data).
- Produces: editor/palet/legend-drag tanpa {CUTI,IZIN,LAIN}; lencana "via pengajuan" di legenda; Masalah memuat selisih saat bulan/divisi dimuat (deep-link `targetPeringatan` dipakai ulang).

- [ ] **Step 1: Write the failing test**

```tsx
it('editor sel tidak menawarkan CUTI/IZIN/LAIN tapi legenda menandainya via pengajuan', async () => {
  render(<Roster />);
  expect(await screen.findByText(/via pengajuan/)).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: /Cuti/ })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web test Roster`
Expected: FAIL (kode cuti masih ditawarkan)

- [ ] **Step 3: Implement filter di choke-point + lencana legenda + fetch selisih ke Masalah + guard eksplisit ganti regex (ikut `BingkaiGeser`, token, Phosphor, tanpa hex/emoji)**

- [ ] **Step 4: Run checks**

Run: `pnpm --filter web typecheck && pnpm --filter web lint && pnpm --filter web test Roster`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/halaman/kelola/Roster.tsx apps/web/src/halaman/kelola/roster/GridRoster.tsx apps/web/src/halaman/kelola/roster/salin.ts apps/web/src/halaman/kelola/Roster.test.tsx
git commit -m "feat(hris): sembunyikan kode cuti dari editor roster"
```
