# Kebijakan data pribadi karyawan (draf, Des 2026)

Draf kerja untuk memenuhi UU No. 27 Tahun 2022 tentang Pelindungan Data
Pribadi (UU PDP) di HRIS Laksamana Muda. Bukan nasihat hukum: periksa ulang
dengan konsultan hukum sebelum disahkan, terutama tenggat dan sanksi, karena
UU PDP sedang dalam rencana perubahan di DPR.

## 1. Data apa yang disimpan dan untuk apa

| Data | Untuk apa | Siapa yang bisa melihat |
|---|---|---|
| Nama, divisi, jabatan, jadwal | Absen, roster, gaji | Karyawan sendiri, Kepala Divisi, HR |
| NIK, tanggal lahir, jenis kelamin, alamat, alamat KTP | Administrasi kepegawaian, BPJS, pajak | Karyawan sendiri, HR |
| No HP, kontak darurat | Menghubungi karyawan atau keluarga saat darurat | Karyawan sendiri, HR |
| Rekening bank, NPWP, PTKP, gaji | Transfer gaji, PPh 21 | Karyawan sendiri (slip), HR, Finance, pemilik |
| Data wajah, foto bukti absen, dan lokasi saat absen | Memastikan absen dilakukan orang yang benar di lokasi kerja | Karyawan sendiri, Kepala Divisi (timnya), HR |

## 2. Pengamanan yang sudah berjalan di sistem

- NIK, alamat, alamat KTP, nomor rekening, dan NPWP disimpan terenkripsi di
  database (aktif setelah SQL `enkripsi-data-pribadi-hris.sql` dijalankan).
- Setiap kali data pribadi dibuka atau diunduh, sistem mencatat siapa, kapan,
  dan dari perangkat apa. Pemilik dan HR bisa membacanya di Kelola → Kontrol →
  Catatan akses. Catatan ini tidak bisa diubah atau dihapus.
- Salah PIN 5 kali: akun dikunci 15 menit.
- Login HR, Finance, dan pemilik berakhir otomatis setelah 12 jam.
- Kepala Divisi hanya melihat timnya sendiri, tanpa NIK, alamat, atau rekening.

## 3. Pemberitahuan privasi untuk karyawan (teks usulan)

Berikan kepada setiap karyawan saat bergabung, dan kepada karyawan lama
sekali, dengan tanda terima (tanda tangan atau centang di aplikasi).

> **Pemberitahuan Data Pribadi Karyawan Laksamana Muda**
>
> Laksamana Muda mengumpulkan dan menyimpan data pribadi Anda (identitas,
> kontak, rekening, NPWP, data kehadiran termasuk foto wajah dan lokasi saat
> absen) untuk keperluan hubungan kerja: absensi, penjadwalan, penggajian,
> BPJS, dan pajak. Data hanya dibuka oleh HR, Finance, dan pemilik sesuai
> tugasnya, disimpan terenkripsi, dan setiap aksesnya dicatat. Data tidak
> dijual atau dibagikan ke pihak lain kecuali diwajibkan hukum (misalnya
> BPJS, kantor pajak) atau untuk transfer gaji ke bank.
>
> Anda berhak melihat dan memperbaiki data Anda (menu Profil di aplikasi),
> meminta salinan, dan menanyakan penggunaannya kepada HR. Setelah hubungan
> kerja berakhir, data disimpan selama masa retensi di bawah lalu dihapus
> atau dianonimkan.

## 4. Siapa boleh mengakses (tinjau tiap 3 bulan)

1. Buka Kelola → Kontrol → Kelola akses. Pastikan hanya orang yang memang
   bertugas di HR yang menjadi admin HRIS, dan daftar Finance di Pengaturan
   hanya berisi staf Finance yang aktif.
2. Saat staf HR/Finance pindah tugas atau keluar, cabut aksesnya hari itu juga.
3. Buka Catatan akses. Periksa apakah ada akses yang tidak wajar: jam di luar
   kerja, unduhan file bank di luar jadwal gajian, atau orang yang tidak
   seharusnya.
4. Jangan pakai satu akun bersama. Setiap orang login dengan akunnya sendiri,
   supaya catatan akses bermakna.

## 5. SOP bila terjadi kebocoran data

1. **Hentikan.** Ganti PIN akun yang dicurigai, cabut aksesnya, dan minta
   pengelola server mengganti kata sandi database bila database yang bocor.
2. **Catat.** Tulis kapan diketahui, data apa, berapa orang, dan dugaan
   penyebabnya. Simpan Catatan akses pada periode itu.
3. **Beri tahu.** UU PDP Pasal 46 mewajibkan pemberitahuan tertulis kepada
   karyawan yang datanya bocor dan kepada lembaga pengawas, paling lambat
   **3 × 24 jam** sejak diketahui. Isi: data apa yang bocor, kapan dan
   bagaimana, serta langkah yang sudah diambil. (Periksa ulang tenggat ini
   dengan konsultan hukum.)
4. **Perbaiki.** Tutup celahnya, lalu catat apa yang diubah supaya tidak
   terulang.

## 6. Masa simpan data mantan karyawan (usulan, perlu diputuskan)

- Data gaji, slip, dan pajak: simpan **10 tahun** (kewajiban dokumen
  perpajakan dan pembukuan).
- NIK, alamat, kontak darurat, rekening: hapus atau anonimkan **2 tahun**
  setelah tanggal keluar, kecuali masih ada urusan yang belum selesai.
- Data wajah: hapus saat karyawan keluar.

Penghapusan otomatis belum dibuat di sistem. Setelah masa simpan disetujui,
fitur ini bisa ditambahkan.

## 7. Kunci enkripsi (penting)

Data terenkripsi hanya bisa dibuka dengan `APP_KEY` di file `.env` server API.
Pemegang akses cPanel wajib menyimpan salinan `APP_KEY` di tempat aman di luar
server (misalnya pengelola kata sandi). Bila `APP_KEY` hilang atau diganti
tanpa prosedur, NIK, alamat, rekening, dan NPWP yang terenkripsi tidak bisa
dibaca lagi.
