# apps/mobile — aplikasi kru (Expo)

Development build (BUKAN Expo Go): `npx expo run:android` / `npx expo run:ios`
membutuhkan dev build karena kode native (VisionCamera, fast-tflite).

## Jalan lokal

```bash
pnpm install
eas init                      # isi projectId di app.json + updates.url
npx expo run:android          # atau run:ios
npx expo start --dev-client
```

API base URL lewat profil EAS (`eas.json`): preview memakai
`https://dev-api.laksamanamuda.id/api/v1`.

## Model wajah (lisensi komersial)

- Pipeline: kamera depan (VisionCamera) + deteksi wajah di perangkat
  (`react-native-vision-camera-face-detector`, MIT; ML Kit di Android, Apple
  Vision di iOS) untuk crop → embedding TFLite (`react-native-fast-tflite`)
  → descriptor float[] + `model` yang sama persis di enrol dan punch.
- **Status lisensi (2026-10-15, diverifikasi): TIDAK ADA model yang di-bundle.**
  Bobot pra-latih komunitas MobileFaceNet/InsightFace (termasuk konversi
  TFLite publik) hanya untuk riset non-komersial — kode InsightFace MIT,
  tetapi bobotnya "non-commercial research only", lisensi komersial terpisah
  (insightface.ai). Karena itu `embedFace()` sengaja melempar error sampai
  pemilik memilih model di bawah dan mencatat sumber+lisensi+SHA256 di sini.
- Opsi untuk pemilik (GERBANG MANUSIA — pilih satu sebelum produksi):

  | Opsi | Sumber + lisensi | Catatan |
  |---|---|---|
  | 1. AuraFace-v1 (fal) | HuggingFace `fal/AuraFace-v1`, **Apache-2.0**, "trained on commercially and publicly available data sources ... for commercial setting" | Kandidat utama; ResNet100/ONNX → perlu konversi TFLite + uji latensi/akurasi di HP + kalibrasi ulang |
  | 2. Lisensi komersial InsightFace | `recognition-oss-pack@insightface.ai` (berbayar) | Melegalkan bobot MobileFaceNet/buffalo; cocok bila ingin tetap `mobilefacenet-v1` |
  | 3. Pencocokan sisi server via provider berlisensi | Kontrak + DPA dengan vendor, data sesuai UU PDP | Mengubah arsitektur (perlu prompt baru); tidak disarankan bila opsi 1/2 jalan |

- Setelah model dipilih: taruh `.tflite` di `assets/models/`, muat dengan
  `loadTensorflowModel(require(...))`, teruskan ke `runEmbedding()` di
  `src/lib/face.ts`, samakan `FACE_MODEL` + `DESCRIPTOR_DIM`, lalu kalibrasi.
- Foto: dikompres JPEG di perangkat (`src/lib/photo.ts`), EXIF/GPS dihapus
  sebelum kirim (re-encode), disimpan di storage privat server. Tidak ada
  liveness (A4).

## Kalibrasi ambang (`wajahAmbang`)

1. Daftarkan 5-10 orang lewat layar dev `app/dev/kalibrasi.tsx` (atau kumpulkan
   descriptor ke JSON lalu `node scripts/kalibrasi.mjs sampel.json
   [--metric=cosine|euclid]`).
2. Bandingkan jarak intra (orang sama) vs inter (orang beda).
3. Usulan awal: titik tengah antara maks intra dan min inter; tulis hasilnya di PR.
4. Nilai final disimpan di `hris_pengaturan` backend (`wajahAmbang` per model).
   Server membaca `{metric, ambang}` per model; default `cosine/0.4` hanya
   placeholder sampai kalibrasi model final selesai.

### Uji HP sungguhan — dev build Android dulu (GERBANG MANUSIA)

Butuh: HP Android fisik + kabel USB + backend lokal/dev yang bisa dijangkau
HP (satu WiFi, atau `adb reverse tcp:8000 tcp:8000`).

```bash
cd apps/mobile
npx expo run:android          # build dev client sekali (lama, ~10-20 mnt)
npx expo start --dev-client   # lalu buka dari dev client di HP
```

Di HP: login → Daftar wajah (2x per orang, 5-10 orang, variasi
cahaya/angle) → salin tiap descriptor ke JSON
`[{orang, v:[...]}]` → `node scripts/kalibrasi.mjs sampel.json` (dan
`--metric=euclid` untuk pembanding) → absen MASUK → PULANG → cek riwayat.
Tulis angka intra/inter + usulan ambang + metrik di PR. Tanpa HP fisik,
langkah ini tidak bisa diklaim selesai.

## Push & geofence

Lihat fase M4: `src/lib/push.ts`, `src/lib/geofence.ts`.
