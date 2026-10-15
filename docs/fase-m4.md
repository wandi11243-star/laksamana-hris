# Fase M4 — push & geofence (mobile)

Branch: `feat/m4-push-geofence` dari `main`.

## File dibuat

- `src/lib/push.ts`: izin notifikasi, kanal Android `pengingat`, token Expo
  didaftarkan ke `POST /hris/devices`, deep link ke layar terkait (pengajuan/skor).
  Payload push TANPA data sensitif (server yang menjaga).
- `src/lib/geofence.ts`: task `hris-geofence` (expo-task-manager) kirim
  ENTER/EXIT ke `POST /hris/geofence-events`; server yang memutuskan kirim
  pengingat atau tidak. Tanpa absen otomatis (A8). Radius dijepit 30-2000,
  maks 20 region (batas OS).
- `app/_layout.tsx`: `siapkanPush()` + `pasangDeepLink()` saat start.
- Izin "Always" + teks Indonesia iOS/Android sudah di `app.json` sejak M1.

## Uji

Dev build Android & iOS fisik: masuk/keluar area → event terkirim → pengingat
muncul. Perlu `eas init` (projectId) + kredensial push FCM/APNs milik pemilik.
