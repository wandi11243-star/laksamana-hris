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

- Embedding: `react-native-fast-tflite` + model **MobileFaceNet v1**
  (`assets/models/mobilefacenet-v1.tflite`, descriptor 192-dim, cosine).
- **Status lisensi: BELUM TERVERIFIKASI.** Sumber kandidat (rilis komunitas
  InsightFace / konversi TFLite publik) belum tentu mengizinkan pemakaian
  komersial. Sebelum produksi, pemilik WAJIB:
  1. memilih file model final,
  2. mencatat sumber URL + lisensi + SHA256 di sini,
  3. memastikan lisensi mengizinkan pemakaian komersial.
- Foto: dikompres di perangkat, EXIF GPS dihapus sebelum kirim, disimpan di
  storage privat server. Tidak ada liveness (A4).

## Kalibrasi ambang (`wajahAmbang`)

1. Daftarkan 5-10 orang lewat layar dev `app/dev/kalibrasi.tsx` (atau kumpulkan
   descriptor ke JSON lalu `node scripts/kalibrasi.mjs sampel.json`).
2. Bandingkan jarak intra (orang sama) vs inter (orang beda).
3. Usulan awal: titik tengah antara maks intra dan min inter; tulis hasilnya di PR.
4. Nilai final disimpan di `hris_pengaturan` backend (`wajahAmbang` per model).

## Push & geofence

Lihat fase M4: `src/lib/push.ts`, `src/lib/geofence.ts`.
