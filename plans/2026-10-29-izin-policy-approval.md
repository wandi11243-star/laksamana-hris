# Izin Policy Approval (B ramping) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tambah policy perizinan per (divisi × jenis) dengan tahap berurutan + 1 syarat ringan di `laksamana-api` (modul `hris`) dan UI Kelola + preview jalur di `laksamana-hris`, tanpa merusak alur 2-tahap lama.

**Architecture:** Policy disnapshot saat pengajuan dibuat; eksekusi generik maju tahap-per-tahap; fallback tanpa kepala ke HR; event/audit per transisi. Tetap di `/api/v1/hris`, envelope `ApiResponse`, gate `module:hris`.

**Tech Stack:** Laravel 13 PHP 8.3+ Pest 4 (api); React Vite TS pnpm vitest eslint (hris); Sanctum Bearer `hris_token`.

**Spec:** Percakapan ini + `laksamana-api/docs/api/hris.md` + `laksamana-api/CONTEXT.md` (istilah Divisi/Kepala Divisi/Karyawan) + audit `laksamana-hris/docs/audit-paritas-talenta-pengajuan-transaksi.html`.

## Global Constraints

- Jangan hapus/migrasi data hidup; tulis kode boleh, eksekusi hanya di salinan lokal (`laksamana-api/tools/restore-dumps.sh`).
- `laksamana-office/` read-only, jangan sentuh.
- v1 envelope: sukses `{data,meta?}` via `ApiResponse::ok/created`, gagal `{error:{code,message,details?}}`.
- `POST .../decision` bawa `{status, nota?, tahap_id?, version?}`; DITOLAK wajib `nota`; konflik `409 version_conflict/already_decided`.
- Head tidak boleh putus milik sendiri; tanpa kepala fallback HR (pertahankan).
- `idempotency_key` replay: `201` baru / `200` replay / `409` payload beda (pertahankan di create).
- Komentar kode Inggris, UI Indonesia, salin nama field/error persis.
- Backend cek: `php artisan test tests/Feature/Hris` saja (jangan full suite). Frontend cek: `pnpm typecheck && pnpm lint && pnpm test` di `apps/web`.

## Review Focus

- Pengajuan lintas divisi / karyawan pindah divisi setelah snapshot: rantai lama tetap jalan, tidak ikut policy baru.
- Tahap tanpa orang (divisi tanpa kepala + tanpa delegasi): fallback HR otomatis, tidak stuck.
- Atasan mengajukan untuk dirinya sendiri: tidak bisa setujui tahap sendiri.
- `min_hari` tepat di batas (misal 3 vs >3): evaluasi inklusif sesuai spec `>=`.
- Policy diubah saat antrean berjalan: yang berjalan pakai snapshot, yang baru pakai policy baru.

---

### Task 1: Backend — migrasi + model policy/tahap/snapshot

**Files:**
- Create: `laksamana-api/database/migrations/2026_10_29_000001_create_hris_izin_policy.php`
- Create: `laksamana-api/app/Modules/Hris/Models/HrisIzinPolicy.php`
- Create: `laksamana-api/app/Modules/Hris/Models/HrisIzinTahap.php`
- Create: `laksamana-api/app/Modules/Hris/Models/HrisPengajuanTahap.php`
- Test: `laksamana-api/tests/Feature/Hris/IzinPolicyModelTest.php`

**Interfaces:**
- Consumes: `CoreRecord` base, tabel `hris_pengajuan`.
- Produces: `HrisIzinPolicy::aktifUntuk(divisiId, jenis)`, `HrisIzinTahap {urutan, peran, aturan, min_hari}` dengan `peran in [ATASAN_LANGSUNG, KEPALA_DIVISI, HR, FINANCE, ORANG_TERTENTU]`, `aturan in [SATU_CUKUP, SEMUA_HARUS_SETUJU]`.

- [ ] **Step 1: Write the failing test**

```php
public function test_policy_aktif_paling_spesifik_menang(): void
{
    $policy = HrisIzinPolicy::aktifUntuk('div-A', 'CUTI');
    $this->assertEquals('div-A', $policy->divisi_id);
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test tests/Feature/Hris/IzinPolicyModelTest.php --filter=test_policy_aktif_paling_spesifik_menang`
Expected: FAIL (class/table belum ada)

- [ ] **Step 3: Implement migrasi + 3 model di file exact di atas**

Kolom policy: `id, divisi_id nullable, jenis, nama, aktif bool, prioritas int, version int`. Tahap: `policy_id, urutan, peran, aturan, min_hari nullable, orang_user_id nullable`. Snapshot: `pengajuan_id, urutan, peran, aturan, status, oleh_id, nota, diputus_at`. Seed default: policy global CUTI/PH/IZIN = rantai lama.

- [ ] **Step 4: Run test to verify it passes**

Run: `php artisan test tests/Feature/Hris/IzinPolicyModelTest.php`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add database/migrations/2026_10_29_000001_create_hris_izin_policy.php app/Modules/Hris/Models/HrisIzin*.php app/Modules/Hris/Models/HrisPengajuanTahap.php tests/Feature/Hris/IzinPolicyModelTest.php
git commit -m "feat(hris): tambah model policy izin per divisi"
```

### Task 2: Backend — resolver + eksekusi snapshot + decision generik

**Files:**
- Create: `laksamana-api/app/Modules/Hris/Services/HrisPolicyResolver.php`
- Modify: `laksamana-api/app/Modules/Hris/Services/HrisRequestService.php`
- Modify: `laksamana-api/app/Modules/Hris/Http/V1/HrisRequestController.php`
- Test: `laksamana-api/tests/Feature/Hris/IzinPolicyFlowTest.php`

**Interfaces:**
- Consumes: Task 1 models + `HrisLingkup`, `HrisDivisiKepala`, `HrisAuditService`.
- Produces: `HrisPolicyResolver::resolve(divisiId, jenis, hari): Collection<HrisIzinTahap>`, `HrisPolicyResolver::snapshot(policy, pengajuan)`, `HrisRequestService::tahapBerikutnya(pengajuan): ?HrisPengajuanTahap`.

- [ ] **Step 1: Write the failing test**

```php
public function test_cuti_4_hari_melewati_hr_lalu_finance(): void
{
    $req = $this->buatPengajuan('CUTI', '2026-11-01', '2026-11-04');
    $this->assertEquals(['HR','FINANCE'], $req->fresh()->tahapan()->orderBy('urutan')->pluck('peran')->all());
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test tests/Feature/Hris/IzinPolicyFlowTest.php --filter=test_cuti_4_hari_melewati_hr_lalu_finance`
Expected: FAIL

- [ ] **Step 3: Implement resolver (pilih spesifik > default, filter min_hari >=, fallback tanpa kepala ke HR) + snapshot saat create + decision maju per tahap (cek peran pemutus via lingkup, cegah self-approve, tulis audit, tutup DITOLAK kapan pun, DISETUJUI hanya jika tahap terakhir)**

- [ ] **Step 4: Run tests**

Run: `php artisan test tests/Feature/Hris`
Expected: PASS (termasuk test lama request tidak merah)

- [ ] **Step 5: Commit**

```bash
git add app/Modules/Hris/Services/HrisPolicyResolver.php app/Modules/Hris/Services/HrisRequestService.php app/Modules/Hris/Http/V1/HrisRequestController.php tests/Feature/Hris/IzinPolicyFlowTest.php
git commit -m "feat(hris): eksekusi policy izin snapshot per tahap"
```

### Task 3: Backend — endpoint Kelola policy + preview jalur

**Files:**
- Create: `laksamana-api/app/Modules/Hris/Http/V1/HrisPolicyController.php`
- Modify: `laksamana-api/app/Modules/Hris/routes/v1.php`
- Test: `laksamana-api/tests/Feature/Hris/IzinPolicyApiTest.php`

**Interfaces:**
- Consumes: Task 1-2.
- Produces: `GET /hris/izin-policy`, `PUT /hris/izin-policy`, `GET /hris/izin-policy/preview?divisi_id=&jenis=&dari=&sampai=` (gate admin `module:hris,admin` untuk PUT, preview boleh crew).

- [ ] **Step 1: Write the failing test**

```php
public function test_preview_mengembalikan_jalur_snapshot(): void
{
    $res = $this->getJson('/api/v1/hris/izin-policy/preview?divisi_id=div-A&jenis=CUTI&dari=2026-11-01&sampai=2026-11-04');
    $res->assertOk()->assertJsonPath('data.tahapan.0.peran', 'HR');
}
```

- [ ] **Step 2: Run test to verify it fails**

Run: `php artisan test tests/Feature/Hris/IzinPolicyApiTest.php --filter=test_preview_mengembalikan_jalur_snapshot`
Expected: FAIL (404)

- [ ] **Step 3: Implement controller tipis (validasi + panggil resolver, envelope ApiResponse, gate admin untuk PUT)**

- [ ] **Step 4: Run tests**

Run: `php artisan test tests/Feature/Hris/IzinPolicyApiTest.php`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add app/Modules/Hris/Http/V1/HrisPolicyController.php app/Modules/Hris/routes/v1.php tests/Feature/Hris/IzinPolicyApiTest.php
git commit -m "feat(hris): endpoint kelola dan preview policy izin"
```

### Task 4: Frontend — layar Kelola Aturan + preview di wizard

**Files:**
- Create: `laksamana-hris/apps/web/src/halaman/kelola/AturanIzin.tsx`
- Modify: `laksamana-hris/apps/web/src/halaman/pengajuan/FormIzinCuti.tsx`
- Modify: `laksamana-hris/apps/web/src/halaman/kelola/KotakKeputusan.tsx`
- Test: `laksamana-hris/apps/web/src/halaman/kelola/AturanIzin.test.tsx`

**Interfaces:**
- Consumes: Task 3 endpoints via `packages/api` (`pnpm gen:api` bila openapi berubah), `useQueryAman`, `StatusAsync`, `LembarBawah`, token `DESIGN.md`.
- Produces: builder urutan tahap (tambah/hapus/geser, pilih peran, aturan, min_hari) + strip `AlurSaya` (preview tahapan).

- [ ] **Step 1: Write the failing test**

```tsx
it('menampilkan jalur HR lalu Finance untuk cuti 4 hari', async () => {
  render(<AturanIzin />);
  expect(await screen.findByText(/Finance/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter web test AturanIzin`
Expected: FAIL

- [ ] **Step 3: Implement layar Kelola (ikut pola PengajuanKelola + tabel manual + paginasi 20 + ekspor XLSX bila perlu) + preview di FormIzinCuti via GET preview + filter KotakKeputusan per tahap saya (tanpa gradient/hex bebas, tanpa emoji, hormati token DESIGN.md, cek 390px & 1366px terang/gelap)**

- [ ] **Step 4: Run checks**

Run: `pnpm --filter web typecheck && pnpm --filter web lint && pnpm --filter web test AturanIzin`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/halaman/kelola/AturanIzin.tsx apps/web/src/halaman/pengajuan/FormIzinCuti.tsx apps/web/src/halaman/kelola/KotakKeputusan.tsx apps/web/src/halaman/kelola/AturanIzin.test.tsx
git commit -m "feat(hris): kelola aturan izin dan preview jalur"
```
