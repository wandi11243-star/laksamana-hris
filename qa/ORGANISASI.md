# QA lokal — Organisasi

## Temuan dan penyebab

Screenshot laporan memperlihatkan panel Divisi/Jabatan dan kanvas bagan berhenti jauh sebelum batas bawah viewport. Penyebabnya adalah tinggi kedua area dikunci ke `100dvh - 12rem`, walaupun shell Kelola hanya menyisakan header halaman dan padding bawah sebesar sekitar 7rem. Pada viewport reproduksi 1914×967, grid berhenti di y873 (tinggi 775 px), meninggalkan ruang kosong 94 px sampai padding bawah.

Panel daftar kiri sudah memiliki `overflow-y-auto`; daftar panjang tetap bisa digulir. Namun tinggi panel terlalu kecil dan bagian bawah layar tidak dipakai. Kanvas memakai React Flow, sehingga node yang berada di luar viewport tetap dijangkau dengan pan, zoom, dan Pas di layar; batas kanvas adalah viewport interaksi, bukan pemotongan isi daftar.

## Perbaikan

Tinggi panel daftar dan kanvas diselaraskan ke `100dvh - 7rem`, sesuai ruang yang tersedia dalam shell desktop Kelola. Batas minimum 32rem, scroll daftar, perilaku pan/zoom/fit, dan pohon khusus mobile tetap dipertahankan.

## Bukti browser lokal

Mock QA sintetis dijalankan pada loopback `127.0.0.1:4185`, dengan Vite pada `127.0.0.1:5185`. Fixture berisi 14 Divisi, 30 Jabatan, dan 48 orang; API lain tidak diproksikan. Tidak ada koneksi ke API dev atau produksi.

- Sebelum: viewport 1914×967, grid `top=98`, `bottom=873`, `height=775`.
- Sesudah: grid `top=98`, `bottom=953`, `height=855`; area daftar `scrollHeight=2607`, `clientHeight=853`.
- Tombol Jabatan 30 terlihat sepenuhnya saat area daftar digulir sampai nilai `scrollTop` maksimum.
- Pada viewport 1366×768, grid berakhir di y754 dan lebar dokumen tetap 1366 px.
- Pada viewport 390×844, pohon struktur tampil; di posisi scroll halaman paling bawah, item terakhir berakhir di y707 dan navigasi bawah mulai di y779. Lebar dokumen 390 px.

| Bukti | Berkas |
|---|---|
| Reproduksi sebelum perbaikan, desktop 1914×967 | `qa/evidence/organisasi-desktop-before.png` |
| Sesudah perbaikan, desktop 1914×967 | `qa/evidence/organisasi-desktop-after.png` |
| Sesudah perbaikan, mobile 390×844 | `qa/evidence/organisasi-mobile-after.png` |

## Pemeriksaan kode

- `pnpm --filter web typecheck` — lolos.
- `pnpm --filter web lint` — lolos.
- `pnpm --filter web build` — lolos. Vite menampilkan peringatan chunk JS lebih dari 500 kB.

Preview browser bawaan sesi tidak tersedia (`available:false`), jadi verifikasi dilakukan dengan `agent-browser` pada server lokal.
