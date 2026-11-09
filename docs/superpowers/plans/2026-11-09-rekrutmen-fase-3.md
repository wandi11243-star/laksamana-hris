# Rencana rekrutmen Fase 3: dari dipanggil sampai bergabung

Status: **disetujui owner 2026-11-09** (jawaban §4). Repo: `laksamana-api`, `laksamana-hris`.
Gambar alur dan layar: `docs/mockup/rekrutmen-fase-3.html`.

Bahan: rancangan GPT-6 Sol, inventaris kode Gemini 3.8 Flash, dicocokkan dengan kode oleh Claude.
Bagian yang sengaja disederhanakan dari rancangan Sol ada di §10.

## 1. Tujuan

HR bisa memanggil kandidat lewat WhatsApp dengan pesan yang sudah jadi, mencatat jadwal wawancara
atau coba kerja, mencatat hasilnya dengan cepat, membuat penawaran, dan mengubah kandidat yang
diterima menjadi karyawan baru (lengkap dengan onboarding) atau anggota pool Pekerja Harian di DW.
Semuanya dari daftar Lamaran yang sudah dipakai sekarang, tanpa pindah aplikasi kecuali ke WA.

## 2. Prinsip

1. **Satu tombol tindakan per baris tetap berlaku.** Tombolnya berganti sesuai keadaan:
   Saring → Panggil → Catat hasil → Tawarkan → Catat jawaban → Jadikan karyawan.
2. **WA dari HP HR sendiri.** Sistem menyiapkan pesannya, HR yang menekan kirim. Tidak ada gateway
   WA berbayar.
3. **Sedikit langkah.** Hadir/tidak datang dan nilai dicatat dalam satu lembar. Jawaban "terima"
   langsung menawarkan "Jadikan karyawan sekarang?".
4. **Tidak ada akun atau data DW yang dibuat diam-diam.** Konversi selalu lewat satu layar ringkasan
   yang dikonfirmasi HR.
5. Kepala Divisi tetap hanya melihat label pemenuhan. Tidak melihat jadwal, nilai, gaji, atau nama.
6. Hak tulis database DW di produksi sudah dicek 9 Nov 2026: akun API punya `ALL PRIVILEGES` di
   `lakk5493_db_dw`, jadi `DwService::savePekerja` bisa dipakai.

## 3. Alur pengguna

### A. Panggil (wawancara atau coba kerja)

1. Di baris lamaran tahap Baru/Disaring, tombol **Panggil**.
2. Lembar "Panggil {nama}": pilih **Wawancara** atau **Coba kerja** (bawaan Coba kerja untuk Pekerja
   Harian), tanggal, jam, lokasi (bawaan dari Pengaturan), yang perlu dibawa (boleh kosong).
3. Di bawahnya pratinjau pesan WA dari template, langsung terisi. HR boleh mengubah teks untuk pesan
   ini saja.
4. **Simpan & buka WhatsApp**: jadwal tersimpan, lamaran maju ke Wawancara, WA terbuka dengan pesan
   terisi. Kalau WA tidak terbuka, ada tombol **Salin pesan**.
5. Ada juga **Simpan tanpa WA** untuk kandidat yang sudah dihubungi lewat telepon.

### B. Wawancara hari ini

- Kartu **Wawancara hari ini** di atas daftar Lamaran: jam, nama, posisi, jenis. Tombol kecil
  **Lihat minggu ini** membuka daftar jadwal 7 hari.
- Beranda HR mendapat pengingat "3 wawancara hari ini".
- **Ubah jadwal** dan **Batalkan** ada di detail. Ubah jadwal menawarkan kirim pesan perubahan lewat
  WA (template kedua).

### C. Catat hasil (satu lembar)

Setelah jam wawancara lewat, tombol baris berubah jadi **Catat hasil**:

1. **Datang?** Ya / Tidak datang.
2. Kalau tidak datang: pilih **Jadwalkan ulang** atau **Tolak** (alasan "Tidak datang wawancara"
   sudah terpilih).
3. Kalau datang: 3–5 kriteria dengan bintang 1–5 (kriteria dari Pengaturan per jenis kerja),
   catatan singkat, dan kesimpulan **Lanjut / Pertimbangkan / Tidak lanjut**.
4. Tombol simpan sesuai kesimpulan: **Simpan & tawarkan**, **Simpan**, atau **Simpan & tolak**.
   Nilai tidak pernah memindah tahap sendiri; HR yang menekan.

### D. Penawaran

1. **Tawarkan**: posisi (terisi), gaji per bulan (Karyawan) atau upah per hari/shift (Pekerja
   Harian), tanggal mulai, catatan syarat. Pratinjau pesan WA penawaran.
2. **Simpan & buka WhatsApp**: lamaran jadi Ditawari.
3. Surat penawaran PDF: lihat P3.

### E. Catat jawaban

Tombol **Catat jawaban** di baris Ditawari:
- **Terima** → lamaran Diterima (aturan kuota Fase 2 tetap) → langsung muncul
  "Jadikan karyawan sekarang?" (atau "Masukkan ke pool Pekerja Harian?"). Boleh "Nanti".
- **Tolak** → lamaran Mundur, dengan alasan singkat.
- **Minta ubah** → HR mengubah penawaran (versi baru), tetap Ditawari.

### F. Jadikan karyawan (jenis Karyawan)

1. Layar ringkasan terisi: nama, HP, email, divisi dan posisi dari lowongan, tanggal mulai dan gaji
   dari penawaran.
2. HR melengkapi yang wajib: jabatan, status kerja (mis. Probation), tim bila ada.
3. Sistem mengecek akun dengan nama sama. Kalau ada dan belum karyawan: **Pakai akun ini** atau
   **Buat akun baru (nama dibedakan)**. Kalau sudah karyawan: berhenti dan tautkan profilnya.
4. **Buat karyawan & mulai onboarding**: akun dibuat (PIN awal mengikuti aturan yang berlaku, lihat
   P6), data karyawan dibuat, onboarding dimulai otomatis, gaji pokok diisi ke Struktur gaji (P5).
5. Hasil: "Karyawan dibuat" dengan tautan ke profil dan checklist onboarding. Kalau satu langkah
   gagal (mis. onboarding), tampil **Lanjutkan** tanpa membuat akun dua kali.

### G. Masukkan ke pool Pekerja Harian

1. Ringkasan: nama, HP, divisi, domisili, upah dari penawaran.
2. Sistem mengecek nomor HP di DW. Ada dan orang sama → **Pakai data DW ini** (tidak ditimpa).
   Ada tapi orang lain → minta nomor lain.
3. **Masukkan ke pool**: `DwService::savePekerja` untuk orang baru. Lamaran mencatat tautannya.
   Tidak membuat akun HRIS.

### H. Kepala Divisi

Tetap label pemenuhan. Tambahan opsional: "Mulai kerja 15 Nov" setelah konversi berhasil (P7).

## 4. Keputusan owner (2026-11-09)

| # | Pertanyaan | Keputusan |
|---|---|---|
| P1 | Coba kerja Pekerja Harian | Hanya jadwal yang dicatat. Bila dibayar, HR mencatatnya di DW seperti biasa. |
| P2 | Nilai wajib sebelum penawaran | Tidak wajib. Tanda "Belum dinilai". |
| P3 | Surat penawaran | PDF otomatis dari sistem (dompdf, pola slip gaji): kop Laksamana Muda, posisi, gaji/upah, tanggal mulai, catatan. |
| P4 | Satuan upah Pekerja Harian | Per hari bawaan, bisa diganti per shift. |
| P5 | Gaji ke Struktur gaji | Ya, sebagai gaji pokok yang bisa diubah HR. |
| P6 | PIN dan aktif | Sama seperti Tambah karyawan: PIN dari HR, kosong = 1111, aktif sejak dibuat. |
| P7 | Tanggal mulai untuk Kepala Divisi | Ya, tanpa nama, setelah konversi berhasil. |
| P8 | Siapa mengubah template WA dan kriteria nilai | **Semua HR** (bukan hanya Admin Modul). |
| P9 | Kriteria bawaan | Karyawan: Sikap, Komunikasi, Pengalaman, Kecocokan jadwal. Pekerja Harian: Kecepatan, Kerapian, Sikap. |
| P10 | Template pesan bawaan | §6. |

## 5. Mesin status

- Tahap lamaran Fase 2 tidak berubah. Panggil memajukan ke INTERVIEW, Tawarkan ke DITAWARI,
  Terima ke DITERIMA, Tolak penawaran ke MUNDUR.
- Jadwal: `TERJADWAL → HADIR | TIDAK_DATANG | DIBATALKAN`. Jadwal ulang = jadwal baru.
- Penawaran: `MENUNGGU → DITERIMA | DITOLAK | DIUBAH` (versi baru dibuat saat diubah).
- Konversi: `BELUM → SELESAI | PERLU_DILANJUTKAN`. Setelah ada konversi, "Batalkan keputusan"
  pada lamaran ditolak (409) supaya akun/DW tidak yatim.

## 6. Template pesan bawaan (P10)

**Panggil wawancara**
> Halo {nama}, terima kasih sudah melamar sebagai {posisi} di Laksamana Muda. Kami mengundang
> Anda wawancara pada {hari}, {tanggal} pukul {jam} di {lokasi}. {yang_dibawa}Mohon balas pesan
> ini untuk konfirmasi. Terima kasih.

**Panggil coba kerja**
> Halo {nama}, kami mengajak Anda coba kerja sebagai {posisi} pada {hari}, {tanggal} pukul {jam}
> di {lokasi}. {yang_dibawa}Mohon balas untuk konfirmasi. Terima kasih.

**Ubah jadwal**
> Halo {nama}, jadwal {jenis} Anda kami ubah menjadi {hari}, {tanggal} pukul {jam} di {lokasi}.
> Mohon balas untuk konfirmasi. Terima kasih.

**Penawaran**
> Halo {nama}, selamat! Kami menawarkan posisi {posisi} di Laksamana Muda dengan {gaji}, mulai
> {tanggal_mulai}. {catatan}Mohon balas apakah Anda menerima tawaran ini. Terima kasih.

`{yang_dibawa}` kosong → kalimatnya hilang. Variabel di luar daftar ditolak saat menyimpan template.

## 7. Model data (koneksi core, satu migrasi dengan down())

- `hris_wawancara`: id, lamaran_id FK, jenis (WAWANCARA/COBA_KERJA), mulai_at (ms), lokasi,
  yang_dibawa, status, wa_dibuka_at, kriteria json (snapshot dengan skor), catatan, kesimpulan
  (LANJUT/PERTIMBANGKAN/TIDAK), dinilai_oleh, dinilai_at, standar CoreRecord.
  Index (lamaran_id, mulai_at), (status, mulai_at).
- `hris_penawaran`: id, lamaran_id FK, versi, posisi, nominal, satuan (BULAN/HARI/SHIFT),
  tanggal_mulai, catatan, surat_path, jawaban (MENUNGGU/DITERIMA/DITOLAK/DIUBAH), jawaban_catatan,
  jawaban_at, standar. Unik (lamaran_id, versi).
- `hris_lamaran`: tambah `konversi` (BELUM/SELESAI/PERLU_DILANJUTKAN), `user_id` nullable,
  `onboarding_id` nullable, `dw_pekerja_id` nullable, `konversi_langkah` json (hasil tiap langkah).
- Setelan: `rekrutmenTemplatePesan` (4 template), `rekrutmenKriteriaNilai` (per jenis kerja),
  `rekrutmenLokasiWawancara`. Boleh diubah semua HR (P8).
- Retensi: kandidat yang sudah dikonversi tidak dihapus otomatis bersama Arsip; CV dan nilai ikut
  aturan 12 bulan Fase 2, tautan konversi dan audit tetap.

## 8. API (`/api/v1/hris`, HR/superadmin)

| Metode | Path | Isi |
|---|---|---|
| GET | `/rekrutmen/jadwal?rentang=hari_ini\|minggu_ini` | Kartu dan daftar jadwal |
| POST | `/lamaran/{id}/wawancara` | Buat jadwal (+ maju ke INTERVIEW), balas `pesan` terisi dan `wa_url` |
| PATCH | `/wawancara/{id}` | Ubah jadwal (+ pesan perubahan) |
| POST | `/wawancara/{id}/hasil` | `{datang, kriteria?, catatan?, kesimpulan?, berubah}` |
| POST | `/wawancara/{id}/batal` | Batalkan |
| POST | `/lamaran/{id}/penawaran` | Buat/ubah penawaran (versi baru) + maju ke DITAWARI, balas pesan |
| POST | `/penawaran/{id}/jawaban` | `{jawaban: TERIMA\|TOLAK\|UBAH, catatan, lewat_kuota?, berubah}` |
| GET | `/penawaran/{id}/surat` | PDF (P3), no-store |
| GET | `/lamaran/{id}/konversi` | Pratinjau terisi + akun/DW yang mirip |
| POST | `/lamaran/{id}/konversi` | Jalankan (idempoten, lanjutkan bila sebagian gagal) |

`GET /lamaran` menambah `aksi` (tombol berikutnya), `jadwal_berikut`, `konversi`. Detail lamaran
menambah jadwal, nilai, penawaran, konversi. Perhatian HR: `wawancara_hari_ini`.

## 9. Layar

1. Daftar Lamaran (arah A): kartu **Wawancara hari ini** di atas kartu tindakan; tombol baris
   mengikuti `aksi`.
2. Lembar **Panggil** (jadwal + pratinjau WA).
3. Lembar **Catat hasil** (datang? + bintang + kesimpulan).
4. Lembar **Tawarkan** dan **Catat jawaban**.
5. Layar **Jadikan karyawan** / **Masukkan ke pool Pekerja Harian** (ringkasan + konfirmasi).
6. Detail lamaran: seksi baru **Langkah berikutnya**, **Jadwal**, **Hasil wawancara**,
   **Penawaran**, **Bergabung** di atas seksi yang sudah ada.
7. Daftar **Jadwal minggu ini**.
8. Pengaturan > Rekrutmen: template pesan (dengan pratinjau), kriteria nilai, lokasi bawaan.
9. Permintaan Tenaga (Kepala Divisi): "Mulai kerja …" (P7).

## 10. Penyederhanaan dari rancangan Sol

- Status pengiriman WA manual ("Sudah saya kirim") dihapus; cukup catat waktu WA dibuka.
- Hadir/tidak datang dan nilai digabung jadi satu lembar "Catat hasil".
- Dua status batal (oleh HR / oleh kandidat) jadi satu "Dibatalkan" dengan catatan.
- Tabel nilai, perubahan jadwal, dan konversi terpisah dilebur: nilai di `hris_wawancara`,
  perubahan jadwal di audit, konversi di kolom `hris_lamaran`.
- Jawaban "terima" langsung menawarkan konversi.

## 11. Tahap kerja (kode oleh Luna, tes juga oleh Luna; Claude memeriksa dan rilis)

1. API jadwal + hasil + setelan template/kriteria + perhatian.
2. Layar Panggil, Wawancara hari ini, Catat hasil, Jadwal minggu ini, Pengaturan.
3. API penawaran + jawaban + surat PDF.
4. Layar Tawarkan dan Catat jawaban.
5. API konversi Karyawan (akun, karyawan, onboarding, struktur gaji) dan DW.
6. Layar konversi + label Kepala Divisi.
7. Uji browser dengan data palsu, dokumen, rilis (migrasi lewat SSH).

## 12. Di luar Fase 3

Website pelamar (Fase 4), AI baca CV (Fase 5), gateway WA otomatis, penugasan DW berbayar untuk coba
kerja, tanda tangan elektronik surat penawaran.
