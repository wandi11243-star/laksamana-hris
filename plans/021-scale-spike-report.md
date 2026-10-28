# Spike 021 — Scale slice ranking (design)

Worktree dibaca: `/tmp/opencode/hris-015` (advisor/015, read-only).
Tanggal: 2026-10-28. Tidak ada file produksi yang diubah.

## 1. Status premis (verifikasi terhadap state terkini)

| Premis spike | State terkini | Bukti |
|---|---|---|
| Overview N+1 + cap 100, "silently incomplete" | Sebagian berubah: cap 100 tetap, tapi **tidak lagi diam-diam** — ada notice eksplisit + label total + baris `cakupan` di ekspor | `apps/web/src/halaman/kelola/Saldo.tsx:40-47,68,276-280,187-189,421` |
| Web tidak punya jalur impor, backend punya calendar import | **Koreksi**: web PUNYA jalur impor kalender (`ImporLibur.tsx` → `POST /hris/calendar/import`). Yang tidak ada di kedua sisi adalah **impor saldo**: tidak ada `POST /hris/balances/import` di `generated.ts`, tidak ada UI impor di `Saldo.tsx` | `apps/web/src/halaman/kelola/ImporLibur.tsx:121`; `packages/api/src/generated.ts:957` (calendar import satu-satunya `*import` di permukaan hris; satu `bulk` lain hanya `account/users/bulk:20`) |
| Adjust ada, log diambil whole-ledger per user + paging klien | Benar, plus sejak advisor/015 ada **cap 200 terbaru berlabel** (riwayat + ekspor memakai himpunan cap yang sama) | `Saldo.tsx:134-161`, `BATAS_RIWAYAT = 200` (`:29`); test cap di `Saldo.test.tsx:189-202` |
| Bulk endpoint sudah ada (STOP condition) | **Tidak ada.** Jalur `balances` server-side hanya 4: `/me`, `/` (scoped), `/adjust`, `/mutations`. Tidak ada `overview`/`bulk`/`import` di `generated.ts` | `generated.ts:974-1024,1682-1698`; `grep overview` → nihil di permukaan hris |
| `ringkas()` 1-bulan server vs badge 14-hari | Terkonfirmasi sebagai kontrak eksplisit: legenda ekspor menulis `"server mengirim ambang 1 bulan"`, satu ambang 14 hari dipakai badge + ringkasan + label via `hitunganHangus` | `Saldo.tsx:184,241`; `saldo-helpers.ts:34-48`; `docs/superpowers/plans/2026-10-28-saldo-p0.md:16,123` |

Yang berubah sejak audit (git log `Saldo.tsx`, commit `297337f..83f82c4`):

1. `2b265ea` — overview jujur: `terpotong` + `gagal[]` + `ditolak` (dulu: potong diam-diam).
2. `54357d0` — sanitasi sel (`selBersih`), satu ambang hangus, identitas pemilik di ekspor.
3. `4b4d825` — satu jalur ekspor (`lib/ekspor-xlsx.ts`) + satu idiom saring (`saringTeks`).
4. `f994f1a` — satu daftar responsif per baris (matchMedia, bukan cabang CSS ganda).
5. `5a6cb06` — XLSX lazy-chunk (keluar dari shell awal).
6. `297337f` — riwayat dibatasi 200 terbaru + label, ekspor memakai himpunan cap yang sama.

## 2. Ukur (langkah 1)

Pemanggil overview (`grep -rn "balances?user" apps/web/src` → 4 hit):

- `halaman/kelola/Saldo.tsx:56` — `muatDaftar`: 1× `GET /hris/pengguna` + `Promise.allSettled(N × GET /hris/balances?user=)`, `N = min(roster, 100)`.
- `halaman/kelola/karyawan/ProfilKaryawan.tsx:145` — 1× per profil dibuka (single-user, bukan masalah skala).
- `Saldo.test.tsx:82,209` — mock + asersi cap-100.
- Non-overview tapi relevan: `StripSaldo.tsx` / `Beranda` / pengajuan memakai `GET /hris/balances/me` (1×, murah).

Volume request layar Saldo harian:

| Crew | Request overview | Keterangan |
|---|---|---|
| 100 | 1 + 100 = **101** (bersamaan via `allSettled`) | Lengkap, tapi 100 GET serentak tiap buka layar |
| 200 | 1 + 100 = **101** | **Tidak lengkap**: 100 orang sisanya tak terlihat kecuali notice "Persempit pencarian" (`Saldo.tsx:276-280`); ekspor menandai `saldo-sebagian-` + baris `cakupan` (`:187-193`) |
| +1 per buka riwayat | `GET /hris/balances/mutations?user=` full ledger | Paging hanya klien (`slice(0, 200)` newest-first, `:154-160`) |

Titik reuse bentuk ekspor (tidak boleh berubah tanpa alasan):

- `barisRingkasanSaldo` → kolom `nama, user_id, ph_saldo, cuti_saldo, jatah_tahunan, hangus_jumlah, kedaluwarsa_terdekat` (`saldo-helpers.ts:81-94`).
- `barisRiwayatSaldo(mutasi, pemilik)` → kolom `user_id, nama, tanggal, jenis, delta, sumber, catatan, kedaluwarsa` (`:96-107`).
- Pola Rekap sebagai preseden sheet-tiga (`Rekap.tsx:63-75`: `Ringkasan` / `Harian` / `Keterangan` via `eksporXlsx` yang sama).
- Nama file/lembar: `saldo[-sebagian]-YYYY-MM-DD[-u-id].xlsx`, `Riwayat[-user_id]` dipotong 31 char (`Saldo.tsx:190-199`); test byte-shape di `Saldo.test.tsx:144-202`.

## 3. Irisan berperingkat (desain, bukan implementasi)

### Slice 1 — Endpoint overview server (dampak terbesar, kirim dulu)

Masalah: 101 request serentak + data tidak lengkap >100 crew di layar harian HR.

- `GET /hris/balances/overview?periode=YYYY-MM&divisi=KODE` → mengembalikan `SaldoRow[]` (+ `total`, `terpotong`) dalam **1 request**.
- Kontrak filter `overview`:
  - `periode`: bulan berjalan default (`hariIniWib().slice(0,7)` seperti pola `ProfilKaryawan.tsx:136`), format `YYYY-MM`.
  - `divisi`: kode divisi opsional, pola query persis Rekap (`divisi_id`, `Rekap.tsx:45-49`).
  - `policy`/jenis: **tidak ada** — non-goal (lihat §5).
  - Pencarian teks tetap klien via `saringTeks` di atas `PenggunaResponse.pengguna` (`id, nama, divisi: string`, `types.ts:604-613`); server tidak perlu param `q` di slice ini.
- Klien: `muatDaftar` ganti `allSettled` → 1× overview; `HasilDaftarSaldo` (`baris/totalRoster/gagal/terpotong`) dipakai ulang apa adanya; notice + label total + nama file `saldo-sebagian-` tetap berlaku sampai server menyatakan lengkap.
- Bentuk ekspor tidak berubah: `barisRingkasanSaldo` / `barisRiwayatSaldo` / legenda `Keterangan` dipakai ulang kolom-per-kolom.
- Estimasi: 101 → 2 request (overview + pengguna, atau 1 bila server mengembalikan nama/divisi), lengkap untuk N berapa pun.

### Slice 2 — Paging log di server (kedua)

Masalah: `GET /mutations?user=` mengambil seluruh ledger tiap buka riwayat; cap 200 hanya di klien.

- `GET /hris/balances/mutations?user=&sebelum=<cursor-tanggal/id>&batas=200` (cursor newest-first, sesuai urutan tampil kini `:154-160`).
- Klien: ganti `slice(0, BATAS_RIWAYAT)` dengan tombol "Muat lebih lama"; label `Menampilkan 200 terbaru dari M mutasi` dipertahankan sebagai status halaman (`:340,406`); ekspor riwayat memakai himpunan yang sedang tampil (kontrak kini: "ekspor memakai himpunan cap yang sama" — jangan diam-diam mengekspor lebih dari yang terlihat).
- Estimasi: ledger besar (crew lama, impor histori) tidak lagi ditransfer utuh per klik riwayat.

### Slice 3 — Impor saldo (terakhir)

Masalah: asimetri ekspor-tanpa-impor khusus Saldo (impor kalender sudah ada dan bukan modelnya — beda domain).

- `POST /hris/balances/import` (baru, pola respons `{ dibuat, diperbarui }` meniru `ImporLibur.tsx:121`) + layar `ImporSaldo` meniru alur `kalender-impor.ts` (parse → `buatPratinjau` status Baru/Ganti/Dilewati + checkbox `dipilih` → POST).
- Format sumber mengikuti kolom ekspor Ringkasan (`user_id, jenis, delta, catatan, kedaluwarsa`) supaya round-trip; validasi memakai `validasiAdjust` per baris (pesan Indonesia persis).
- Peringkat terbawah: tidak ada rasa sakit pengguna yang terukur hari ini (adjust satuan cukup untuk koreksi), dan ini satu-satunya slice yang menambah permukaan server baru.

Urutan kirim: **overview → paging-log → impor**. Slice 1 dan 2 independen dan bisa paralel; slice 3 setelah keduanya (memakai kontrak overview untuk pratinjau).

## 4. Checklist preservasi `ringkas()` (wajib lolos tiap slice)

"Ringkasan" = `barisRingkasanSaldo` + `hitunganHangus` + legenda; semantics:

1. Ambang server `hangus_dekat` **tetap 1 bulan, backend read-only** (`laksamana-api`; `saldo-p0.md:16`).
2. Satu ambang frontend **14 hari, 0..14, WIB** via `hitunganHangus(r, 14)` untuk badge + ringkasan + ekspor (`saldo-helpers.ts:34-48`, `Saldo.tsx:241`, legenda `:184`).
3. `kedaluwarsa ?? tanggal` fallback + min-date `terdekat` (`kedaluwarsaTerdekat`, `:10-19`).
4. `selBersih` di semua sel string ekspor (anti-rumus spreadsheet, `:52-59`).
5. Pesan `validasiAdjust` byte-persis (`Isi user, delta, dan catatan.` / `Delta harus bilangan bulat -365..365 dan bukan 0.`, `:115-127`).
6. Kunci urut `nama|cuti|ph|hangus` (`urutSaldo`, `:70-79`).
7. Notice & label: `Menampilkan 100 dari N orang. Persempit pencarian.` / `Menampilkan 200 terbaru dari M mutasi.` / `Total X orang (dari N roster)` / baris `Keterangan.cakupan` + prefix file `saldo-sebagian-`.
8. Perilaku gagal: `gagal[]` disembunyikan + `Coba lagi`; `ditolak` (403) tanpa fetch saldo (`Saldo.tsx:51-53,281-289`, test `:212-228`).

## 5. Non-goal eksplisit

- **Policy engine** (aturan akrual/kuota per kebijakan): tidak didesain di spike ini; overview mengembalikan angka jadi seperti kini.
- **Campuran roster–leave**: tidak ada join roster↔saldo di server; divisi hanya filter.
- **Label Inggris**: seluruh UI Indonesia dipertahankan (termasuk daftar "sengaja TIDAK ditiru" dari audit paritas Talenta — berkas audit `docs/audit-paritas-talenta-pengajuan-transaksi.html` **tidak ada di worktree ini**, jadi daftarnya dirujuk via `docs/superpowers/plans/2026-10-28-saldo-p0.md:11,123` dan konvensi kode kini; verifikasi ulang terhadap audit saat implementasi).

## 6. Bukti STOP-condition

Bulk overview **belum ada** server-side: 4 jalur balances di `packages/api/src/generated.ts` (`/me:974`, `/:991`, `/adjust:1008`, `/mutations:1682`), `grep overview` nihil di permukaan hris, semua operasi balances tanpa query-param terdefinisi. Desain di §3 berlaku (bukan laporan STOP).
