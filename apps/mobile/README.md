# apps/mobile — aplikasi kru (Expo)

Development build (BUKAN Expo Go): kode native (VisionCamera,
onnxruntime-react-native) hanya jalan di dev build.

## Jalan lokal

```bash
pnpm install
eas init                      # isi projectId di app.json + updates.url
npx expo run:android          # atau run:ios
npx expo start --dev-client
```

API base URL lewat profil EAS (`eas.json`): preview memakai
`https://dev-api.laksamanamuda.id/api/v1`.

## Model wajah — YuNet + SFace (keputusan A2, 2026-10-15)

- Pipeline sekali-jepret (hemat memori, tanpa real-time): kamera depan
  (VisionCamera) → foto 640px → YuNet 320x320 (deteksi + 5 landmark) →
  tolak bila 0 atau >1 wajah → similarity-transform ke 112x112 (template
  ArcFace/SFace standar) → SFace int8 → vektor 128-dim → normalisasi L2.
  `model` = `sface-2021dec-int8`, metrik cosine. Tidak ada liveness (A4).
- Implementasi mengikuti persis `face_detect.cpp` + `face_recognize.cpp`
  (OpenCV 4.x) dan `demo.py`/`sface.py` OpenCV Zoo: input YuNet BGR 0-255
  tanpa mean; skor = sqrt(clamp(cls)·clamp(obj)); ambang deteksi 0.9, NMS
  0.3; input SFace RGB 0-255 112x112; cosine dinormalisasi L2.
- Catatan: opsi lama (MobileFaceNet TFLite, AuraFace, lisensi InsightFace)
  dibatalkan oleh keputusan A2 di atas.

| File di `assets/models/` | Sumber | Lisensi (dari file LICENSE di direktorinya) | SHA256 | Ukuran |
|---|---|---|---|---|
| `face_detection_yunet_2026may.onnx` (dinamis; 2023mar statis tidak dipakai) | https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2026may.onnx | **MIT** (Copyright (c) 2020 Shiqi Yu) | `ebafce4e3c118d6554634be5c27ab333b4c047a9a8c3faf1d7cf93101c22f0f0` | 229.738 byte |
| `face_recognition_sface_2021dec_int8bq.onnx` (int8 block-quantized, `block_size=64`) | https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec_int8bq.onnx | **Apache-2.0** ("All files in this directory are licensed under Apache 2.0") | `fb143eea07838aa532d1c95df5f69899974ea0140e1fba05e94204be13ed74ee` | 10.667.852 byte |

- Lisensi bobot vs data latih: file LICENSE di atas melisensikan **bobot
  dan kode demo**. SFace dilatih di atas arsitektur MobileFaceNet dengan
  loss SFace (paper arXiv 2205.12010); sumbernya **tidak menyebutkan
  lisensi dataset latihnya**. Risiko residu ini dicatat di sini sesuai
  keputusan A2 (pemilik sudah menerima).
- Ambang awal (sebelum kalibrasi HP): referensi demo SFace (`sface.py`)
  `threshold_cosine = 0.363` (similarity). Server membandingkan **jarak**
  ≤ ambang, jadi ambang awal = 1 − 0.363 = **0.637**, metrik cosine.
  Perintah untuk HR/pemilik (JANGAN di-commit sebagai kode):
  `PUT /api/v1/hris/settings {"data":{"wajahAmbang":{"sface-2021dec-int8":{"metric":"cosine","ambang":0.637}}}}`
- Foto: dikompres JPEG di perangkat (`src/lib/photo.ts`), EXIF/GPS dihapus
  sebelum kirim (re-encode), disimpan di storage privat server. Tidak ada
  liveness (A4).

## Kalibrasi ambang (`wajahAmbang`)

1. Di HP dev build, buka layar dev `app/dev/kalibrasi.tsx`: ambil 2+ foto
   per orang untuk 5-10 orang (variasi cahaya/angle). Layar mencatat
   waktu per jepretan dan menghitung usulan ambang (titik tengah p99-intra
   dan p1-inter) beserta FAR/FRR. Alternatif: salin descriptor ke JSON lalu
   `node scripts/kalibrasi.mjs sampel.json`.
2. Nilai final disimpan di `hris_pengaturan` backend (`wajahAmbang` per
   model) lewat perintah di atas. Default server `cosine/0.4` hanya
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
cahaya/angle) → layar kalibrasi menghitung ambang + FAR/FRR + waktu
per jepretan → absen MASUK → PULANG → cek riwayat. Tulis angka
intra/inter + usulan ambang + metrik + waktu di PR. Tanpa HP fisik,
langkah ini tidak bisa diklaim selesai.

## Push & geofence

Lihat fase M4: `src/lib/push.ts`, `src/lib/geofence.ts`.
