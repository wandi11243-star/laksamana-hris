# apps/web — HRIS PWA

Satu PWA React: layar kru (mobile-first) + area Kelola (desktop-first).
Keputusan terkunci: brief 16 Okt 2026; backend: `laksamana-api` ADR-0010.

## Perintah

```bash
pnpm --filter web dev      # dev server
pnpm --filter web build    # build produksi (VITE_API_BASE_URL baked)
pnpm --filter web preview  # pratinjau build
```

Build membaca `VITE_API_BASE_URL` (default `https://dev-api.laksamanamuda.id/api/v1`).

## Dokumen terkait

- Indeks rencana: `plans/README.md`; audit paritas Talenta→HRIS:
  `docs/audit-paritas-talenta-pengajuan-transaksi.html`.
- Layanan sidik wajah `apps/wajah`: produksi di `/face/v1` lewat Traefik;
  dev lokal via proxy Vite (`/face` → `127.0.0.1:8080`, lihat
  `vite.config.ts`). `VITE_*` dibaca saat **build** — ganti = build ulang;
  contoh env: `.env.example` di root.

## Struktur `src/`

- `halaman/`: Masuk, Beranda, Penjaga (route guard), Kalibrasi (`/dev/kalibrasi`,
  HR saja). Layar kru penuh: PR 5.
- `komponen/`: TataLetakKru (navigasi bawah), TataLetakKelola (sidebar),
  StatusAsync (memuat/kosong/gagal/offline), LembarBawah (sheet), DialogFoto.
- `komponen/ui/`: komponen dasar shadcn/ui (base React Aria) bergaya Office,
  lihat bagian di bawah.
- `lib/`: api (Bearer + 401), auth, query, konfig, fitur, pasang, peramban,
  versi, `utils` (`cn`), `sisip` (`asChild`).
- `lib/wajah/`: pipeline on-device (YuNet + SFace int8, `onnxruntime-web`
  WASM) + komponen `Kamera` (live camera saja). Model di `public/models`.
- `gaya/token.css`: token Laksamana (DESIGN.md di root) + nama semantik shadcn
  (`primary`, `input`, `ring`, `destructive`, …) yang menunjuk ke token itu.
- `gaya/gerak.css`: semua animasi dan umpan balik tekan (`.tombol`).

## Komponen dasar (`komponen/ui/`)

Layar tidak menata tombol, isian, atau kartu sendiri; pakai komponen ini.

| Komponen | Pakai untuk | Catatan |
|---|---|---|
| `Button` | semua aksi | varian `default` (emas), `outline`, `bahaya` (teks coral), `kuning`, `biru`, `putih` (di latar gelap), `ghost`, `link`; ukuran `default`, `sm`, `icon` (semua 44px). `onClick`/`disabled` adalah alias `onPress`/`isDisabled`. Tautan router: `<Button asChild><Link/></Button>` |
| `Input`, `Textarea`, `NativeSelect` | isian form | `NativeSelect` untuk form (pemilih bawaan HP). `Input ukuran="filter"` untuk tanggal/bulan di toolbar; `type="search"` otomatis memakai ukuran filter. Target sentuh mobile tetap 44px. |
| `Combobox` (lewat `komponen/PilihPengguna`) | memilih karyawan | pencarian nama/divisi dalam dropdown React Aria; `semuaLabel` menambahkan pilihan reset dan memakai ukuran filter |
| `Label` | label isian | bungkus kontrolnya: `<Label>Nama<Input/></Label>` |
| `Checkbox`, `Switch` | ya/tidak | teks label adalah anaknya: `<Checkbox isSelected onChange>Aktif</Checkbox>` |
| `Select` (lewat `komponen/Pilih`) | filter ringkas di Kelola | listbox React Aria |
| `Tabs` | ganti tampilan (Jadwal, Roster) | `selectedKey`/`onSelectionChange`, panel `TabsContent id` |
| `ToggleGroup` | satu pilihan wajib (arah absen, jenis) | `selectionMode="single" disallowEmptySelection` |
| `Card`, `cardVariants()` | kartu dan pesan kosong | `asChild` untuk `<p>`/`<li>`/`<section>`; varian tint (`kuning`, `teal`, …) satu per layar |
| `Badge` | status | selalu berisi kata; pasangan warna lolos AA |
| `Table` | tabel data | HTML biasa; bingkai menggulir ke samping di layar sempit |
| `Dialog` | dialog di tengah | `isOpen`/`onOpenChange`, `DialogTitle` atau `aria-label`, `DialogClose` |

Komponen baru dari registry: `pnpm dlx shadcn@latest add <nama>` (gaya
`aria-nova` di `components.json`), lalu ganti kelasnya ke token Laksamana dan
ikon ke Phosphor sebelum dipakai. Periksa kontras warna baru dengan skrip
kontras (AA 4.5:1 teks, 3:1 tepi kontrol).

## Model wajah

Model dipakai dua sisi dari kode pipeline yang sama (`packages/wajah`):
HP (on-device, hanya `/dev/kalibrasi`) lewat `onnxruntime-web`, dan
layanan `apps/wajah` lewat `onnxruntime-node`. Alur kru (absen, daftar)
menghitung di layanan: HP tidak lagi mengunduh data ini (S8).

| Berkas | Sumber | Lisensi | sha256 |
|---|---|---|---|
| `public/models/face_detection_yunet_2026may.onnx` | opencv_zoo (`face_detection_yunet`), commit `68686fc` laksamana-hris | MIT | `ebafce4e3c118d6554634be5c27ab333b4c047a9a8c3faf1d7cf93101c22f0f0` |
| `public/models/face_recognition_sface_2021dec_int8.onnx` | opencv_zoo (`face_recognition_sface`), unduh LFS dari GitHub | Apache-2.0 | `2b0e941e6f16cc048c20aee0c8e31f569118f65d702914540f7bfdc14048d78a` |

sha256 penuh: lihat `git log` PR 4. Catatan: aset lama memakai varian
`int8bq`, tetapi berkas itu mencantumkan bobot sebagai input graf yang
wajib diisi sehingga tidak bisa jalan di ONNX Runtime (error
`input 'conv_1_conv2d_weight' is missing in 'feeds'`). Varian `int8`
satu garis keturunan (model id `sface-2021dec-int8`), 128 dimensi,
ternormalisasi, dan terbukti terpisah di test (`intra=0.19 inter=0.77`
pada fixture).

## Fixture wajah (test saja, bukan foto karyawan)

- `src/lib/wajah/__fixtures__/obama-a.jpg`: potret resmi Gedung Putih,
  public domain (Wikimedia Commons).
- `src/lib/wajah/__fixtures__/obama-b.jpg`: crop potret keluarga 2011
  (Pete Souza, public domain), orang sama, jepretan beda.
- `src/lib/wajah/__fixtures__/merkel-b.jpg`: Armin Linnartz,
  CC BY-SA 3.0 de ("Angela Merkel, Juli 2010", Wikimedia Commons).

## Kelola Akses

`/kelola/akses` (superadmin) memakai akun yang sama dengan Office
(`/account/*`) untuk akun aktif, akses HRIS, admin HRIS, dan modul Teams.
Halaman yang ditutup per orang disimpan lewat `/hris/akses-halaman` dan
dibaca dari `halamanDitutup` di `/hris/me/today`
(`src/lib/halaman-akses.ts`). Menutup halaman hanya menyembunyikannya di
aplikasi; hak data tetap diputuskan server. Panduan (`/panduan`) mengikuti
akses akun yang sedang masuk.

Coba tanpa server: `npx vite --config vite.demo.config.mjs` (admin demo
080000000002 / 135790, DW demo 080000000001 / 246810).
Data contohnya ada di `vite.demo.data.mjs`; semuanya karangan dan perubahan
(selain Kelola Akses) tidak disimpan.

