# Rencana rekrutmen Fase 1: permintaan tenaga dan lowongan

**Tujuan:** kepala divisi bisa meminta tambahan orang dari HP, HR bisa memeriksa, mengubah jumlah dan biaya, atau membuka lowongan sendiri, lalu menerbitkan lowongan. Siapa yang menyetujui diatur lewat setelan.

**Pembaca:** agen pelaksana dan peninjau yang tidak punya konteks percakapan. Kalau kode tidak cocok dengan rencana ini, berhenti dan laporkan, jangan menebak.

**Repo:** `laksamana-api` dan `laksamana-hris`, berdampingan di `/home/dwipapap/Projek/laksamana`. Titik awal: `origin/main` terbaru tiap repo (saat ditulis: api `d00d0d5`, hris `88bce38`). Buat branch baru dari sana, jangan dari branch lain yang sedang aktif.

**Status:** belum dikerjakan.

**Wajib dibaca:** `laksamana-api/docs/adr/0013-hris-rekrutmen-kandidat-lamaran-dan-ai-di-vps.md`, istilah Permintaan Tenaga, Lowongan, dan Penyetuju Rekrutmen di `laksamana-api/CONTEXT.md`, serta mockup `docs/mockup/rekrutmen-fase-1.html`. Mockup adalah rujukan tata letak dan teks. Kalau berbeda dengan aturan di rencana ini, rencana ini yang menang.

## Prinsip

1. **Ramah untuk HR.** Satu tombol utama per baris, sesuai keadaan baris itu. Status memakai bahasa sehari-hari, bukan kode. Layar memberi tahu apa yang perlu dilakukan berikutnya.
2. **Satu jalur.** HR yang membuka lowongan sendiri tetap membuat Permintaan Tenaga, supaya aturan persetujuan dan log aktivitasnya sama.
3. **Biaya milik HR.** Kepala divisi tidak pernah menerima biaya dari API, bukan sekadar disembunyikan di layar.
4. **Disetujui tidak berarti tayang.** Persetujuan hanya membuat draf lowongan.
5. **Tidak ada alur kandidat di fase ini.** Tab Pelamar tetap memakai layar lama sampai Fase 2.

## Keputusan owner

| No | Keputusan |
|---|---|
| K1 | Kepala divisi menentukan jumlah yang diminta. HR bisa mengubah jumlah dan biaya |
| K2 | HR bisa membuka lowongan tanpa permintaan kepala divisi |
| K3 | Penyetuju diatur lewat setelan. Bawaannya HR memutuskan sendiri |
| K4 | Rekrutmen mencakup Karyawan dan Pekerja Harian |
| K5 | Kepala divisi tidak melihat biaya dan kandidat, dan tidak ikut mewawancarai |
| K6 | Biaya tidak tampil di lowongan publik (Fase 4) |

Tiga penjelasan dari rencana ini, bukan keputusan owner, mohon dikoreksi kalau keliru:

- **Cukup satu persetujuan dari daftar penyetuju,** tidak berurutan. Superadmin boleh menggantikan kalau penyetuju berhalangan.
- **Perkiraan biaya opsional,** dan layar memberi peringatan kalau kosong saat diteruskan ke penyetuju.
- **Setelan penyetuju hanya bisa diubah Admin Modul HRIS,** seperti setelan pencairan cuti.

## Aturan yang harus diikuti kode

**Kolom baru `hris_permintaan_tenaga`** (migrasi baru di koneksi `core`, tanpa mengubah migrasi lama):

| Kolom | Isi |
|---|---|
| `jenis_kerja` | `KARYAWAN` atau `PEKERJA_HARIAN`, bawaan `KARYAWAN` |
| `jumlah_final` | bilangan bulat 1 sampai 100, nullable, diisi HR |
| `alasan_ubah` | teks sampai 255 huruf, wajib kalau `jumlah_final` berbeda dari `jumlah` |
| `biaya_per_orang` | bilangan bulat rupiah, nullable, hanya HR. Karyawan berarti per bulan. Pekerja Harian berarti per shift, dan layar mengusulkan tarif posisi dari setelan DW kalau ada |

**Kolom baru `hris_lowongan`:** `divisi`, `jenis_kerja`, `jumlah`, `biaya_per_orang`, `deskripsi` (text nullable), `tutup_tgl` (date nullable), `terbit_at`, `terbit_oleh`. Isi `status` bertambah `DRAF`. Lowongan lama yang `BUKA` tetap `BUKA`. Jangan menambah kolom publik seperti slug di fase ini.

**Setelan baru** di `HrisSettingsService::DEFAULTS`: `rekrutmenPenyetuju`, bawaan `[]`, dibersihkan dengan `cleanIds`. `HrisOfficeController` menolak non-admin (403) kalau mengubahnya, mengikuti pola setelan pencairan cuti.

**Status permintaan:**

```text
MENUNGGU_HR ─ HR setuju, daftar penyetuju kosong ───→ DISETUJUI + draf Lowongan
MENUNGGU_HR ─ HR setuju, daftar penyetuju terisi ───→ MENUNGGU_SETUJU
MENUNGGU_SETUJU ─ penyetuju setuju ─────────────────→ DISETUJUI + draf Lowongan
MENUNGGU_HR / MENUNGGU_SETUJU ─ kembalikan ─────────→ DIKEMBALIKAN (catatan wajib)
DIKEMBALIKAN ─ pemohon atau HR kirim ulang ─────────→ MENUNGGU_HR
MENUNGGU_HR / MENUNGGU_SETUJU ─ tolak ──────────────→ DITOLAK (catatan wajib)
selain status final ─ pemohon atau HR batalkan ─────→ DIBATALKAN
```

- `MENUNGGU_OWNER` diganti `MENUNGGU_SETUJU`. Migrasi memetakan baris lama. Kolom `owner_oleh`, `owner_at`, dan `owner_nota` tetap ada dan kini berarti penyetuju. Di API muncul sebagai `penyetuju_oleh`, `penyetuju_at`, `penyetuju_nota`.
- Persetujuan dan pembuatan draf lowongan ada dalam satu transaksi. Dua kali tekan tidak membuat dua lowongan.
- Semua perubahan memeriksa `berubah` lewat `HrisDivisiService::assertVersion`. Tab yang basi mendapat 409.
- Mengubah jumlah atau biaya saat `MENUNGGU_SETUJU` tidak boleh menyertakan persetujuan lama: kembalikan dulu ke HR.
- Pembuat permintaan yang juga HR boleh menyetujui kalau daftar kosong, dan namanya tetap tercatat.
- `jumlah_final`, `alasan_ubah`, dan `biaya_per_orang` lama dan baru masuk `HrisAuditService`.

**Siapa boleh apa:**

| Aksi | Kepala divisi | HR | Penyetuju | Superadmin |
|---|---|---|---|---|
| Ajukan permintaan | Divisi sendiri | Semua divisi | Tidak | Lewat HR |
| Lihat permintaan | Divisi sendiri, tanpa biaya | Semua | Yang menunggunya, dengan biaya | Semua |
| Ubah jumlah dan biaya | Tidak | Ya | Tidak | Ya |
| Putus `MENUNGGU_HR` | Tidak | Ya | Tidak | Ya |
| Putus `MENUNGGU_SETUJU` | Tidak | Hanya kalau ada di daftar | Ya | Ya |
| Kirim ulang | Permintaan sendiri | Ya | Tidak | Ya |
| Lihat dan kelola lowongan | Tidak | Ya | Tidak | Ya |

**Bentuk respons.** `bentukPermintaan` menerima penanda boleh biaya. Tanpa penanda itu, `biaya_per_orang` dan audit biaya tidak ada sama sekali di JSON.

**Celah yang harus ditutup.** `HrisPelamarController::lowongan` saat ini tidak memeriksa peran, sehingga semua kru yang login bisa membaca lowongan. Karena lowongan kini memuat biaya, endpoint ini wajib khusus HR, ditambah tes 403 untuk kru dan kepala divisi. Kepala divisi membaca keadaan lowongan dari permintaannya.

**Endpoint:**

| Metode | Rute | Isi |
|---|---|---|
| POST | `/hris/permintaan` | Tambah `jenis_kerja` |
| PATCH | `/hris/permintaan/{id}` | Ubah isi. Pemohon hanya saat `DIKEMBALIKAN`. HR saat belum final |
| POST | `/hris/permintaan/{id}/decision` | `{status, nota, jumlah_final?, alasan_ubah?, biaya_per_orang?, berubah}`. `status` bertambah `DIKEMBALIKAN` |
| POST | `/hris/permintaan/{id}/kirim-ulang` | Dari `DIKEMBALIKAN` ke `MENUNGGU_HR` |
| POST | `/hris/lowongan` | HR membuka sendiri. Membuat permintaan dengan angka final, lalu mengikuti status di atas |
| PATCH | `/hris/lowongan/{id}` | Ubah draf: posisi, jumlah, deskripsi, kriteria, biaya, tanggal tutup |
| POST | `/hris/lowongan/{id}/terbit` | `DRAF` ke `BUKA`. Posisi dan jumlah wajib terisi |

`GET /hris/me/today` ditambah `bolehSetujuRekrutmen`. Peringatan di `HrisPerhatianService`: `permintaan_menunggu` untuk HR dan penyetuju sesuai statusnya, `lowongan_draf` untuk HR.

## Tahap

### Tahap 1: API

- Migrasi, model, setelan, status, endpoint, dan `docs/api/hris.md`, `docs/db/hris.md`, `openapi.json`.
- Ubah `tests/Feature/Hris/B5RekrutmenTest.php` yang memakai alur Owner lama.

Tes wajib di `tests/Feature/Hris`:

- Daftar kosong: HR setuju langsung membuat draf lowongan.
- Daftar terisi: HR setuju ke `MENUNGGU_SETUJU`, HR yang tidak ada di daftar ditolak, penyetuju dan superadmin bisa.
- Kepala divisi hanya bisa divisi sendiri, dan JSON-nya tidak memuat biaya.
- Mengubah jumlah tanpa alasan ditolak.
- Dua kali setuju hanya menghasilkan satu lowongan, dan `berubah` basi mendapat 409.
- HR membuka lowongan sendiri tetap kena aturan penyetuju.
- Kembalikan, kirim ulang, lalu setujui menyimpan riwayat di audit.
- Draf tidak muncul sebagai lowongan buka. Terbit mengubah status dan mencatat nama.
- Kru dan kepala divisi mendapat 403 di `GET /hris/lowongan`.
- HR non-admin ditolak saat mengubah `rekrutmenPenyetuju`.

### Tahap 2: layar kepala divisi dan penyetuju

- `pnpm gen:api`.
- Rute kru `/permintaan-tenaga` di `TataLetakKru`, tampil kalau `lingkup` adalah `divisi` atau `bolehSetujuRekrutmen` benar.
- Pintu masuk dari Beranda, di menu yang sama dengan Persetujuan.
- Kepala divisi: daftar "Permintaan saya" dan form "Minta tambahan orang", seperti layar A dan B di mockup.
- Pilihan Pekerja Harian menampilkan keterangan: untuk menambah orang baru, sedangkan kebutuhan orang di shift tertentu tetap lewat modul Daily Worker.
- Penyetuju: kartu keputusan seperti layar E di mockup, dengan jumlah, biaya, dan alasan.

### Tahap 3: layar HR

- `/kelola/rekrutmen` menjadi hub dengan `TabHub`: Kebutuhan, Lowongan, Pelamar. Tab Pelamar memakai bagian pelamar dari `Rekrutmen.tsx` tanpa perubahan perilaku.
- Pindahkan menu Rekrutmen dari grup "Lainnya" yang terlipat ke grup yang langsung terlihat di `hubKelola.ts`.
- Tab Kebutuhan: kotak "Perlu ditindak" dengan pola `KotakKeputusan`, tabel di desktop, kartu di HP, dan panel periksa memakai `LembarBawah`, seperti layar C dan F.
- Dialog "Buka lowongan" dan tab Lowongan dengan formulir draf, seperti layar D.
- Topik baru "Rekrutmen" di `halaman/kelola/pengaturan` memakai `KartuPertanyaan` dan `PilihPengguna`, seperti layar G.
- Teks status memakai satu peta label, tanpa kode mentah.

Periksa di browser dengan API lokal dan data palsu: 390px dan 1366px, terang dan gelap.

### Tahap 4: rilis

1. Migrasi tidak otomatis. Owner menjalankan SQL migrasi di phpMyAdmin dev lalu produksi sesuai `docs/deploy.md`. Agen hanya menyiapkan SQL dan memeriksa dulu dengan baca saja bahwa tabelnya masih kosong atau bagaimana isinya.
2. Merge dan deploy API lewat `tools/deploy-ssh.sh`, dev lalu produksi.
3. Merge dan deploy web.
4. Perbarui `docs/arsitektur-hris.html` dan `docs/temuan-fitur-hris.md`.

## Di luar rencana ini

- Kandidat, Lamaran, Arsip Kandidat, tahap seleksi, wawancara, penawaran.
- Website pelamar dan kolom publik lowongan.
- AI, dan perbaikan `tapis()` yang memindah tahap. Keduanya masuk fase berikutnya.
- Penerimaan Pekerja Harian ke modul DW.
- Permintaan shift di modul DW tidak diubah sama sekali.

## Kapan harus berhenti dan bertanya

- Tabel `hris_permintaan_tenaga` atau `hris_lowongan` di dev atau produksi ternyata berisi data dengan status yang tidak ada di rencana ini.
- Tidak ada cara mengetahui "HR" untuk pemilih penyetuju tanpa membuka data karyawan yang lebih luas dari `PilihPengguna`.
- Penulisan apa pun ke data dev atau produksi selain deploy. Tes hanya memakai database lokal dan data palsu.
