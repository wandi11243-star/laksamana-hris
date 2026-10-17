# Rencana gerak PWA: terasa seperti aplikasi HP (refinement)

Mode **Operate**: gerak melayani umpan balik, status, dan kesinambungan.
Kru memakai HP Android kelas menengah-bawah, sering satu tangan dan terburu-buru
saat jam masuk. Tidak ada koreografi saat halaman dimuat; tidak ada yang membuat
orang menunggu. Refinement saja: copy, urutan seksi, warna, ukuran, dan logika
bisnis (A10–A26, W*, P*, S*) tidak berubah.

Lanjutan dari [rencana-wajah-peta-sheet.md](rencana-wajah-peta-sheet.md) (S1–S3).
Utilitas bersama: `apps/web/src/lib/gerak.ts` (murni, bisa dites) + gaya di
`apps/web/src/gaya/gerak.css`. Token di `apps/web/src/gaya/token.css`.

## 1. Token

| token | nilai | pakai |
|---|---|---|
| `--gerak-cepat` | 120ms | umpan balik tekan, toggle |
| `--gerak-sedang` | 220ms | perubahan status, muncul/hilang elemen |
| `--gerak-layar` | 320ms | pindah layar, sheet masuk |
| `--gerak-fokus` | 560ms | momen fokus (absen tercatat) saja |
| `--kurva-tiba` | `cubic-bezier(0.16, 1, 0.3, 1)` | masuk / tiba |
| `--kurva-pergi` | `cubic-bezier(0.4, 0, 1, 1)` | keluar (±70% dari masuk) |
| `--kurva-standar` | `cubic-bezier(0.2, 0, 0, 1)` | perubahan di tempat |

Tanpa bounce/elastic. Tanpa angka durasi lepas di komponen.

Catatan implementasi: prop `viewTransition` react-router 7 hanya hidup di data
router; aplikasi ini memakai `BrowserRouter` deklaratif sehingga prop itu no-op.
Efeknya dikerjakan `navigasiPandangan()` di `lib/gerak.ts` yang memanggil
`document.startViewTransition` langsung bila didukung, kalau tidak kembali ke
navigasi biasa. Prop `viewTransition` tetap dipasang (tidak merusak, siap pakai
bila router bermigrasi). Daftar blokir rute `RUTE_TANPA_PANDANGAN` tersedia bila
transisi terbukti merusak kamera/Leaflet di suatu rute.

## 2. Momen fokus: cap absen tercatat (±560ms, setelah Kirim berhasil)

1. Salinan bingkai oval (garis utuh) di atas bingkai putus-putus: utuh lalu
   menyusut + memudar. Hanya `transform`/`opacity`.
2. Kartu hasil naik dari bawah (`--kurva-tiba`); jam `HH:MM WIB` skala 0.92→1;
   `LencanaStatus` menyusul ±80ms.
3. Warna ikut status lewat token yang ada (sukses/tunggu/info). Status antrean
   tiba tenang tanpa skala (tidak merayakan).
4. `navigator.vibrate` try/catch: pendek untuk VALID, dua ketukan untuk antrean,
   hanya bila didukung.
5. Teks hasil sudah di DOM saat animasi mulai (`role="status"` tetap).

## 3. Kesinambungan

- Tab bawah + Link utama Beranda: transisi pandangan berarah (tab kanan dari
  kanan, tab kiri dari kiri via indeks; sub-layar dorong dari kanan, kembali
  dari kiri). Header + nav bawah diam (`view-transition-name` sendiri,
  `animation: none`). Tanpa dukungan → pindah biasa tanpa error. Kelola: hanya
  crossfade 150ms (fade konten, tanpa geser, tanpa view transition).
- Indikator tab aktif: satu elemen pil meluncur (`transform`), bukan latar
  per-tab.
- Absen langkah 1→2: kartu lokasi turun keluar, kamera dari bawah, angka langkah
  crossfade, kembali membalik. Peta tidak di-transform (pembungkus keluar
  `pointer-events: none`, kamera tetap mount segera).
- LembarBawah: masuk `--gerak-layar` + `--kurva-tiba`, keluar ±70% +
  `--kurva-pergi` (tunda unmount sampai selesai + pengaman 400ms), latar redup
  fade. Lepas usap di bawah ambang memantul `--kurva-tiba`. Dua tinggi S2
  (ringkas/penuh) via FLIP Web Animations API.
- Pose daftar 3: indikator bergeser (scaleX), centang `--gerak-sedang`, salah
  arah goyang ±6px 2 siklus ≤300ms.

## 4. Umpan balik

- `:active` skala 0.97 + gelap 120ms (`.btn`, tile, tab, baris ketuk; disabled
  diam; tap-highlight transparan karena ada state pengganti).
- Tombol `Mengirim…`: spinner CSS dalam tombol, lebar luar tidak berubah
  (tombol full-width), `aria-hidden`.
- `StatusAsync`: jeda 300ms anti-kedip + fade.
- Galat/peringatan: fade + geser 4px, tanpa goyang.
- Siapkan: progress `scaleX` + transisi `--gerak-sedang`, tahap crossfade,
  centang sekali.
- GPS: ring denyut di marker "saya" (berhenti saat posisi didapat; tab
  tersembunyi tidak merender frame sehingga loop berhenti sendiri), tombol
  perbarui berputar saat mencari.
- Banner (versi/pasang/chat): slide-down kecil sekali saat mount.

## 5. Anggaran

- Loop berhenti saat hidden/tak tampil (peramban tidak melukis tab
  tersembunyi; elemen ter-unmount).
- `will-change` hanya selama seret sheet (JS tambah/hapus).
- Daftar Kelola tanpa animasi selain tekan.
- Stagger tile Beranda hanya sekali per muat aplikasi, total ≤200ms
  (8 × 25ms). Ragu → lewati (mudah dimatikan: flag modul).

## 6. Reduced motion (`prefers-reduced-motion: reduce`, disengaja per kelas)

| animasi | jalur reduce |
|---|---|
| Slide layar/tab/pil | crossfade 150ms atau instan, tanpa translate |
| Momen hasil | fade 150ms + getar, tanpa skala/translate |
| Goyang salah arah | hanya ganti warna teks |
| Denyut GPS, putar, spinner | statis (teks status tetap ada) |
| Tekan | gelap saja, tanpa skala |

Bukan `* { animation: none }`: umpan balik opacity/warna/status tetap terbaca.
