# Rekrutmen Fase 4: website karir (rencana kerja)

Ditulis 21 November 2026. Berdasar `rekrutmen-fase-4-bekal.md` (keputusan 10 Nov tetap berlaku)
dan jawaban owner 21 Nov. Berkas ini adalah **kontrak bersama** tiga pekerjaan paralel:
API (`laksamana-api`), HRIS (`laksamana-hris`), website (`laksamana-karir`, repo baru).
Kalau ada yang berbeda dengan bekal, berkas ini yang berlaku.

## Jawaban owner 21 Nov

1. Belum ada cek pengacara. Teks persetujuan dibuat **bisa diubah HR** di Pengaturan Rekrutmen,
   dengan nomor versi, supaya hasil cek pengacara nanti cukup diketik ulang tanpa rilis kode.
2. Permintaan tarik persetujuan dan hapus data ditangani **HR** (pakai Hapus Kandidat yang sudah ada).
   Website menampilkan kontak HR untuk permintaan itu (setelan `karirKontakHr`).
3. Halaman kosong: ajakan follow Instagram (setelan `karirInstagram`, bawaan `https://instagram.com/laksamanamuda.id`).
4. **Tanpa Turnstile** untuk awal. Penggantinya: field jebakan (honeypot), waktu isi minimal,
   batas kiriman per IP, kunci idempotensi, cek isi berkas.
5. Coding: Claude Sonnet 5.5.

## A. Data (`laksamana-api`, satu migrasi `core`)

`hris_divisi` (tambah):
- `karir_ringkas` string(200) null — satu kalimat di kotak divisi.
- `karir_deskripsi` text null — "Tentang divisi" di halaman detail.

`hris_lowongan` (tambah):
- `slug` string(140) null, unique — dibuat saat terbit dari posisi (`barista`, `barista-2` bila bentrok). Stabil: tidak berubah walau posisi diedit.
- `kode_link` string(12) null — acak, dibuat saat terbit (dipakai hanya bila `tampil = LINK`).
- `tampil` string(10) default `WEBSITE` — `WEBSITE` | `LINK`.
- `tentang_peran` text null, `tanggung_jawab` text null, `kualifikasi_publik` text null — teks berformat sederhana: baris diawali `- ` jadi butir, baris kosong jadi paragraf baru.
- `waktu_kerja` json null — subset dari `["PAGI","SORE","MALAM","BERGANTIAN"]`.
- `usia_min` unsignedTinyInteger null.

`hris_lamaran` (tambah):
- `asal` string(30) null — dari `?dari=` (huruf kecil, `[a-z0-9_-]`, maks 30).
- `undangan_id` ulid null.
- `formulir` json null — snapshot jawaban formulir (lihat D).
- `kunci_kirim` string(64) null, unique — idempotensi kiriman publik.
- `nomor_sama` boolean default false — ada Kandidat lain dengan `hp_hash` sama.
- `nomor_bukti` string(12) null, unique — kode bukti untuk pelamar, mis. `LM-7K3Q9X`.

Tabel baru `hris_karir_undangan`:
- `id` ulid, `kandidat_id` ulid, `lowongan_id` ulid null, `lamaran_id` ulid null,
  `tujuan` string(10) `LAMAR` | `LENGKAPI`, `token_hash` char(64) unique,
  `status` string(10) `MENUNGGU` | `TERPAKAI` | `DICABUT`, `dibuat_oleh` string(120),
  `terpakai_at` bigint null, `dicabut_at` bigint null, timestamps, version.

Tabel baru `hris_karir_persetujuan`:
- `id` ulid, `lamaran_id` ulid, `kandidat_id` ulid, `jenis` string(20) `REKRUTMEN` | `SIMPAN`,
  `versi` unsigned int, `teks` text (salinan teks yang disetujui), `setuju` boolean,
  `cv_sha256` char(64) null, `waktu` bigint (ms server), `ip_hash` char(64) null, timestamps.

Setelan HRIS baru (pakai mekanisme settings yang ada, kunci `rekrutmen*`/`karir*`):
- `karirPersetujuan`: `{versi: int, rekrutmen: string, simpan: string}` — bawaan versi 1 dengan draf teks wajar berbahasa Indonesia (proses data untuk rekrutmen ini; simpan data untuk lowongan berikutnya, opsional). Menyimpan teks yang berbeda menaikkan `versi`.
- `karirKontakHr`: string (bawaan kosong), `karirInstagram`: string.

## B. API publik `/api/v1/karir` (tanpa auth)

Semua respons memakai envelope `{data, meta}` / `{error:{code,message,details}}`.
CORS untuk `/api/v1/karir/*` saja: origin dari config `laksamana.karir.origins`
(env `KARIR_ORIGINS`, bawaan `https://career.laksamanamuda.id,http://localhost:3005`).
Header semua rute karir: `Cache-Control: no-store`. Rute undangan juga `Referrer-Policy: no-referrer`.

Lowongan publik = `status = BUKA`, `terbit_at` tidak null, dan (`tutup_tgl` null atau `tutup_tgl >= hari ini WIB`), dicek di query.

### `GET /karir/lowongan?q=&divisi=&jenis=&waktu=`
Hanya `tampil = WEBSITE`. Respons:
```json
{ "data": {
    "jumlah": 3,
    "divisi": [
      { "kode": "BAR", "nama": "Bar", "ringkas": "…", "lowongan": [
          { "slug": "barista", "posisi": "Barista", "jenis_kerja": "KARYAWAN",
            "waktu_kerja": ["PAGI","SORE"], "usia_min": 18, "tutup_tgl": "2026-12-01" } ] } ],
    "filter": { "divisi": [{"kode":"BAR","nama":"Bar","jumlah":2}], "jenis": ["KARYAWAN","PEKERJA_HARIAN"], "waktu": ["PAGI","SORE","MALAM","BERGANTIAN"] },
    "instagram": "https://instagram.com/…" } }
```
`q` cocok ke posisi/nama divisi (case-insensitive). Divisi tanpa lowongan cocok tidak ikut.

### `GET /karir/lowongan/{slugAtauSlugKode}`
`{slug}` untuk `tampil = WEBSITE`; `{slug}-{kode_link}` untuk `tampil = LINK` (juga menerima `{slug}-{kode_link}` untuk WEBSITE). Lowongan `TUTUP` atau lewat tanggal tetap dibalas dengan `terbuka: false`. Draf / tidak ada → 404 `not_found`.
```json
{ "data": { "slug": "barista", "posisi": "Barista", "jenis_kerja": "KARYAWAN",
  "divisi": { "kode": "BAR", "nama": "Bar", "ringkas": "…", "deskripsi": "…" },
  "tentang_peran": "…", "tanggung_jawab": "…", "kualifikasi": "…",
  "waktu_kerja": ["MALAM"], "usia_min": 18, "tutup_tgl": null,
  "terbit_at": "2026-11-21T03:00:00Z", "terbuka": true, "hanya_link": false } }
```
Tidak pernah memuat: id internal, biaya, jumlah, kriteria internal, hitungan pelamar.

### `GET /karir/persetujuan`
`{ "data": { "versi": 1, "rekrutmen": "…", "simpan": "…", "kontak_hr": "…" } }`

### `POST /karir/lamaran` (multipart/form-data)
Field: `slug` (slug atau slug-kode), `nama` (wajib, ≤120), `hp` (wajib, 8–15 digit setelah normalisasi `08`/`62`/`+62`), `domisili` (wajib, ≤120), `email` (opsional, valid), `pengalaman` (wajib, ≤1000; boleh "Belum berpengalaman"), `kesiapan` (KARYAWAN: wajib, ≤200 — kapan bisa mulai), `ketersediaan` (PEKERJA_HARIAN: wajib, ≤300 — hari/jam), `cv` (file opsional, PDF saja dicek dari magic bytes `%PDF`, ≤5 MB), `setuju_rekrutmen` (wajib `1`), `setuju_simpan` (`0`/`1`), `versi_persetujuan` (harus = versi aktif, selain itu 409 `persetujuan_berubah` dengan teks baru di `details`), `dari` (opsional), `kunci` (wajib, 16–64 char, dibuat klien sekali per formulir), `situs` (honeypot: harus kosong), `mulai_ms` (ms epoch saat formulir dibuka).

Aturan:
- Honeypot terisi atau `now - mulai_ms < 3000` → balas **201 palsu** dengan bentuk sukses biasa, tidak menyimpan apa pun.
- Batas per IP: 10 kiriman / jam / IP (RateLimiter Laravel, kunci hash IP), kelebihan → 429 `terlalu_sering`.
- `kunci` sudah pernah dipakai → balas 200 dengan bukti lamaran yang sama (idempotensi).
- Lowongan tutup → 409 `lowongan_tutup`.
- Kandidat **selalu baru** (jalur publik tidak pernah mencari atau mengungkap kandidat lama). Bila `hp_hash` sudah ada di kandidat lain → `nomor_sama = true` pada lamaran (hanya terlihat HR). Jangan pakai jalur yang melempar `hp_sudah_ada`.
- Lamaran: `sumber = WEBSITE`, tahap `BARU`, `asal`, `formulir` = {pengalaman, kesiapan|ketersediaan, email?}, CV disimpan lewat `CvBerkas` (privat), ekstraksi teks dibungkus try/catch dengan batas waktu: gagal → lamaran tetap tersimpan.
- Simpan baris `hris_karir_persetujuan` untuk REKRUTMEN (setuju) dan SIMPAN (sesuai pilihan), dengan salinan teks, versi, `cv_sha256`, waktu server, `ip_hash`.
- Retensi: bila `setuju_simpan = 0`, kandidat ditandai agar dihapus mengikuti aturan retensi yang ada setelah lamaran diputus (pakai mekanisme `hapus_setelah`/retensi yang sudah ada; jangan buat cron baru).
- Respons 201: `{ "data": { "nomor_bukti": "LM-7K3Q9X", "posisi": "Barista", "waktu": "2026-11-21T03:00:00Z" } }`.
- Galat validasi 422 `validation_failed` dengan `details.fields = {nama: "…", …}` (pesan Indonesia, dekat isian).
- CV > 5 MB → 422 dengan pesan: "Ukuran CV maksimal 5 MB. Simpan ulang dari Canva atau aplikasi lain dengan ukuran lebih kecil." Bukan PDF → "CV harus berupa PDF."

### `GET /karir/undangan/{token}`
Token salah/dicabut/terpakai → 404 `undangan_tidak_berlaku` (pesan sama untuk semua, tidak membocorkan status). LAMAR ke lowongan tutup → 404 yang sama.
```json
{ "data": { "tujuan": "LAMAR", "nama_samar": "Bu***i", "hp_samar": "08******123",
  "lowongan": { …bentuk detail publik… }, "persetujuan": { …seperti GET /karir/persetujuan… } } }
```
### `POST /karir/undangan/{token}` (multipart)
- LAMAR: field seperti `/karir/lamaran` **tanpa** nama/hp (diambil dari kandidat); boleh `kontak_baru` (teks ≤200, usulan perubahan kontak, disimpan ke `formulir.kontak_baru`, kandidat tidak ditimpa). Membuat Lamaran baru (`sumber = WEBSITE`, `undangan_id`). Bila kandidat sudah punya lamaran di lowongan itu → 409 `lamaran_sudah_ada`.
- LENGKAPI: field `cv` (opsional), persetujuan, `pengalaman` opsional; menempel CV dan persetujuan ke `lamaran_id` yang ada, `sumber` lamaran tidak diubah.
- Undangan menjadi `TERPAKAI` **di transaksi yang sama** dengan penyimpanan; galat validasi tidak menghabiskan undangan.
- Respons sama dengan `/karir/lamaran`.

## C. API HR (auth, HR/superadmin, di bawah `/api/v1/hris`)

- `PATCH /hris/lowongan/{id}`: lowongan `BUKA` kini boleh diubah untuk isian publik saja (`tentang_peran`, `tanggung_jawab`, `kualifikasi_publik`, `waktu_kerja`, `usia_min`, `tampil`, `tutup_tgl`, `deskripsi`); `posisi/jumlah/biaya/kriteria` tetap hanya di DRAF. Audit `lowongan_publik_diubah` dengan daftar kunci yang berubah.
- `POST /hris/lowongan/{id}/terbit`: tambah `tampil` opsional (bawaan `WEBSITE`). Membuat `slug` dan `kode_link`.
- `bentukLowongan()` (HR) tambah: `slug`, `kode_link`, `tampil`, `tentang_peran`, `tanggung_jawab`, `kualifikasi_publik`, `waktu_kerja`, `usia_min`, `url_publik` (`{KARIR_URL}/lowongan/{slug}` atau `…/{slug}-{kode}` bila LINK; config `laksamana.karir.url`, env `KARIR_URL`, bawaan `https://career.laksamanamuda.id`).
- Divisi: `PATCH` divisi yang sudah ada menerima `karir_ringkas`, `karir_deskripsi`; bentuk divisi memuatnya.
- Lamaran (`bentukLamaran`/detail): tambah `asal`, `undangan_id`, `formulir`, `nomor_sama`, `nomor_bukti`, `persetujuan` (daftar `{jenis, versi, setuju, waktu}` di detail).
- Undangan:
  - `GET /hris/karir/undangan?kandidat_id=&lamaran_id=` → daftar `{id, tujuan, lowongan_id, lowongan_posisi, lamaran_id, status, dibuat_oleh, created_at, terpakai_at, dicabut_at}`.
  - `POST /hris/karir/undangan` `{tujuan, kandidat_id, lowongan_id?|lamaran_id?}` → membuat token acak 32 byte (base64url), menyimpan hash, **mencabut undangan MENUNGGU lain** untuk pasangan yang sama; balas sekali `{…undangan, url: "{KARIR_URL}/undangan/{token}", wa_url}` (`wa_url` = `https://wa.me/{hp kandidat}?text=…` berisi pesan singkat + url).
  - `POST /hris/karir/undangan/{id}/cabut` → `DICABUT`.
- Pengaturan: kunci `karirPersetujuan`, `karirKontakHr`, `karirInstagram` dapat dibaca/diubah lewat endpoint settings rekrutmen yang ada.
- Perbarui `docs/api/hris.md` (bagian baru "Rekrutmen Fase 4: website karir") dan `openapi.json` (`tools/openapi-check.php` harus hijau).

## D. HRIS web (`laksamana-hris`)

Regenerasi `packages/api` dari openapi baru (atau tambah tipe manual di `types.ts` bila generator belum dijalankan). Layar:
- **Dialog Terbitkan** (`LowonganRekrutmen.tsx`): pilihan "Tampil di website karir" (bawaan) / "Hanya lewat link", plus isian publik.
- **Form/detail lowongan**: isian Tentang peran, Yang akan dikerjakan, Kualifikasi (publik), Waktu kerja (centang Pagi/Sore/Malam/Bergantian), Usia minimal; bisa diubah saat BUKA. Tombol **Salin link** dengan pilihan sumber (WA, Instagram, Facebook, Lainnya → `?dari=wa` dst.), **Lihat di website**, dan ganti status tampil.
- **Divisi** (halaman Organisasi atau Pengaturan divisi yang ada): isian "Ringkasan untuk website karir" dan "Tentang divisi".
- **Detail lamaran**: lencana "Website" + asal, peringatan "Nomor HP sama dengan kandidat lain" bila `nomor_sama`, jawaban formulir, persetujuan (versi + waktu), nomor bukti.
- **Undangan**: di detail kandidat (Arsip) tombol "Undang melamar" (pilih lowongan BUKA) dan di detail lamaran tombol "Minta lengkapi CV & persetujuan". Setelah dibuat: tampilkan link sekali dengan Salin dan Kirim lewat WA. Daftar undangan dengan status dan tombol Cabut.
- **Pengaturan Rekrutmen**: grup baru "Website karir": teks persetujuan (dua textarea, versi tampil, peringatan bahwa menyimpan menaikkan versi), kontak HR, link Instagram.

## E. Website `laksamana-karir` (repo baru)

Nuxt 4 SSR (Node server), TypeScript, Tailwind v4. `DESIGN.md` sendiri mengikuti identitas Laksamana Muda dari `laksamana-homepage` (Plus Jakarta Sans, warna dan nada dari `PRODUCT.md`/`src/assets/main.css`). Mode terang. Semua teks UI Indonesia di satu berkas `app/copy/id.ts`.

Halaman:
- `/` — judul, kotak cari, tombol filter (HP: panel geser), "N lowongan tersedia". Kiri (desktop): filter centang divisi, jenis kerja, waktu kerja. Kanan: kotak per divisi (nama, ringkasan, buka-tutup) berisi baris lowongan (posisi, label jenis & waktu, panah). Hasil cari membuka kotak yang cocok. Keadaan kosong: ajakan follow Instagram; filter tanpa hasil: tombol reset.
- `/lowongan/[slug]` — tombol kembali, header berwarna (posisi, divisi, label), Tentang divisi, Tentang peran, Yang akan dikerjakan, Kualifikasi (+ "Min. 18 tahun"), tombol Lamar. Tutup → keterangan "Lowongan ini sudah ditutup" tanpa tombol lamar. Meta OG per lowongan di HTML awal (judul, deskripsi singkat, gambar OG statis merek). `?dari=` diteruskan ke formulir.
- `/lowongan/[slug]/lamar` — formulir satu halaman untuk HP (lihat B), label selalu terlihat, `inputmode="tel"` untuk HP, target sentuh ≥44px, galat dekat isian, data tidak hilang saat kiriman gagal, tombol kirim terkunci saat mengirim, `kunci` dibuat sekali per formulir (crypto.randomUUID). Pekerja harian: catatan "Diterima berarti masuk daftar pekerja harian, bukan jaminan langsung mendapat shift." Persetujuan: dua centang tanpa centang bawaan, teks dari API.
- `/terkirim` (atau layar di halaman yang sama) — nomor bukti, posisi, waktu, langkah berikutnya ("HR akan menghubungi lewat WhatsApp bila lolos seleksi awal"), tanpa janji waktu.
- `/undangan/[token]` — nama & HP tersamar terkunci, formulir LAMAR atau LENGKAPI. `noindex`, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`, OG generik.
- `/sitemap.xml` (lowongan WEBSITE saja) dan `robots.txt` (blokir `/undangan/`).
- Panggilan API dilakukan server-side untuk SSR halaman (base `NUXT_API_BASE`, runtime, bukan build-time), kiriman formulir boleh dari browser langsung ke API (`NUXT_PUBLIC_API_BASE`) atau lewat server route Nuxt sebagai proxy. Pilih proxy server route `/api/kirim` agar CORS tidak dibutuhkan dari browser dan IP asli diteruskan lewat `X-Forwarded-For`.
- Dockerfile (node:22-alpine, `node .output/server/index.mjs`, port 3000) dan `.github/workflows/ci.yml` (lint + typecheck + build). Workflow deploy menyusul setelah aplikasi Dokploy dibuat.

## Urutan dan uji

Tiga pekerjaan berjalan paralel mengikuti kontrak ini. Agen **tidak menjalankan tes**; orkestrator
menjalankan semua tes di akhir: Pest `tests/Feature/Hris` (filter Karir/Rekrutmen/Lamaran) di API,
typecheck/lint/vitest di HRIS, typecheck/lint/build di karir, lalu uji ujung ke ujung lokal
(API lokal + karir lokal + HRIS lokal, CV buatan).
