# HRIS local QA

Harness ini hanya untuk QA lokal. Semua data sepenuhnya sintetis dan berada di memori proses Node; aplikasi tidak diarahkan ke API dev atau produksi. Endpoint yang tidak dipetakan mengembalikan `501 qa_mock_unmapped` dan tidak pernah diteruskan ke host lain.

## Menjalankan

Terminal pertama, dari root repo:

```sh
node qa/mock-hris.mjs
```

Terminal kedua, juga dari root repo. URL API disetel eksplisit sebelum Vite dijalankan:

```sh
VITE_API_BASE_URL=http://127.0.0.1:4183/api/v1 pnpm --filter web exec vite --host 127.0.0.1 --port 5183 --strictPort
```

Buka `http://127.0.0.1:5183/`. Mock hanya bind ke loopback `127.0.0.1:4183`.

## Akun sintetis

PIN semua akun: `4183`.

| Nama masuk | Peran fixture | Nama tampilan |
|---|---|---|
| `081200000001` (nomor HP) | Pekerja Harian (DW) self-service | Sari Pagi |
| `hr` | Anggota daftar HR di settings (lingkup semua), bukan admin modul HRIS | Maya HR |
| `hrisadmin` | Admin modul HRIS (bolehKelola + bolehAturKomponen) | Raka Admin HRIS |
| `superadmin` | Admin modul HRIS, lingkup semua, dapat mengatur komponen | Raka Admin |
| `finance` | Akses Finance payroll | Nina Finance |
| `kru` | Karyawan reguler self-service | Bima Bar |

## Kontrol skenario

Dari tab aplikasi, jalankan lewat Console/DevTools:

```js
await fetch('http://127.0.0.1:4183/__qa/fail?mode=off')
```

Mode yang tersedia: `off`, `empty`, `error`, `401`. Mode `empty` mengembalikan daftar karyawan dan pengajuan kosong dengan bentuk respons valid. `error` mengembalikan 503 untuk GET. `401` membuat sesi uji berakhir. Kembali ke `off` setelah skenario.

Status: `http://127.0.0.1:4183/__qa/status`.

## Fixture

Data fixture mencakup kontrak Bima yang berakhir 31 Oktober 2026, roster lintas Oktober–Desember, shift DW pada beberapa tanggal/divisi, permintaan penugasan, koreksi absen, pengajuan berlampiran PNG dan PDF, snapshot payroll Oktober, skor, serta daftar kosong/error. GET `/dw/overview` memfilter penugasan menurut `from`/`to`; endpoint mutasi DW memberi respons sintetis dalam memori. Persetujuan pengajuan dan pengajuan koreksi juga mengubah state mock. GET pengumuman dan perubahan profil mengembalikan daftar kosong; respons profil mengikuti `ProfilResponse` agar fixture tidak melempar error render. Endpoint `/hris/kelola/roster-impor/*` memakai identitas dan jadwal sintetis tetap untuk uji importer; data yang dibuat hanya hidup di memori mock dan hilang saat proses dimulai ulang. Ini hanya fixture, bukan verifikasi produk. Restart mock mengembalikan state awal.

Untuk mensimulasikan jurnal `APPLYING` setelah reload, akun `hrisadmin` dapat membuat batch uji lewat `POST /__qa/roster-import/applying`; buka ID hasilnya pada `?batch=<id>`. Mock mengembalikan recovery token hanya kepada pemilik. Jalur ini hanya membuktikan alur UI dan tidak memverifikasi otorisasi server, marker Jadwal, atau pembatasan tulis di API.

Mock login HRIS memberi akses UI `/kelola` hanya untuk `hrisadmin` dan `superadmin`, mengikuti kontrak backend. `hr` mewakili keanggotaan daftar HR settings (`lingkup=semua`) tanpa `bolehKelola` atau `bolehAturKomponen`. Peran DW untuk fixture HR/admin diatur khusus demi simulasi kalender; ini bukan bukti bahwa keanggotaan HR settings memberi akses modul DW pada backend.

Jangan mengubah perintah Vite menjadi URL API lain. Jangan menambahkan proxy atau fallback jaringan ke mock.
