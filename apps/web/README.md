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

## Struktur `src/`

- `halaman/`: Masuk, Beranda, Penjaga (route guard), Kalibrasi (`/dev/kalibrasi`,
  HR saja). Layar kru penuh: PR 5.
- `komponen/`: TataLetakKru (navigasi bawah), TataLetakKelola (sidebar),
  StatusAsync (memuat/kosong/gagal/offline).
- `lib/`: api (Bearer + 401), auth, query, konfig, fitur, pasang, peramban, versi.
- `lib/wajah/`: pipeline on-device (YuNet + SFace int8, `onnxruntime-web`
  WASM) + komponen `Kamera` (live camera saja). Model di `public/models`.
- `gaya/token.css`: token desain (emas `#8B6914`, status, terang saja).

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
