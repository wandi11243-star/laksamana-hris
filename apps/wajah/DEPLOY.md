# DEPLOY layanan wajah (manual, oleh owner)

Urutkan sesuai S12: PR API (flag `false`) → API deploy → layanan ini hidup
+ healthz OK → PR web di jam sepi. Jangan merge PR web sebelum healthz OK.

## 1. Secret (sekali, lalu saat rotasi)

Buat secret acak 32 byte dan satu id kunci, mis.:

```bash
openssl rand -hex 32   # → HRIS_FACE_SECRET
# HRIS_FACE_KID mis. "2026-10-a"
```

Isi nilai **yang sama** di dua tempat:

- `.env` API cPanel (dev dulu, lalu produksi): `HRIS_FACE_SECRET`,
  `HRIS_FACE_KID` (+ `HRIS_FACE_SECRET_LAMA`/`HRIS_FACE_KID_LAMA` saat
  rotasi, hapus yang lama setelah ±3 menit).
- Env aplikasi Dokploy layanan wajah (langkah 2).

## 2. Aplikasi Dokploy baru

- Nama: `laksamana-hris-wajah`. Source: image
  `ghcr.io/wandi11243-star/laksamana-hris-wajah:dev` (workflow `deploy`, dijalankan
  manual dari tab Actions, membangunnya; webhook `DOKPLOY_WAJAH_WEBHOOK_URL`
  memicu redeploy).
- Domain: `hris.laksamanamuda.id`, path `/face` diteruskan ke kontainer
  **tanpa strip** (layanan sendiri melayani `/face/...`), port 8080.
- Env: `HRIS_FACE_SECRET`, `HRIS_FACE_KID`, `WAJAH_WORKER=2`
  (VPS 4 core, RAM 8 GB dipakai bersama aplikasi lain; AuraFace ±350 MB
  per worker, ±0,3 detik per foto. Naikkan ke 3 bila 503 `sibuk` sering
  muncul di log).
- Healthcheck: `GET /face/healthz` (Docker image sudah membawa
  `HEALTHCHECK` yang sama).

## 3. Verifikasi

```bash
curl https://hris.laksamanamuda.id/face/healthz
# {"ok":true,"model":"auraface-v1","rev":"..."}
```

`rev` = 12 hex pertama SHA-256 model AuraFace (cocok dengan build).

## 4. Rotasi kunci

1. Isi `HRIS_FACE_SECRET_LAMA` + `HRIS_FACE_KID_LAMA` di API dengan nilai
   lama, ganti `HRIS_FACE_SECRET`/`HRIS_FACE_KID` di kedua tempat dengan
   nilai baru (API dulu, lalu redeploy layanan ini).
2. Bukti hanya berumur 120 detik, jadi kunci lama aman dihapus setelah
   ±5 menit.

## 5. Operasional

- Log layanan hanya `{durasiMs, kode, status}` per permintaan: foto tidak
  pernah disimpan atau ditulis ke log.
- Saat ramai permintaan antre (≤ 15 detik) lalu `sibuk` (503); HP mencoba
  ulang otomatis dua kali sebelum menampilkan galat. 50 absen serentak
  dengan 2 worker selesai ±10–15 detik. Bila 503 terus-menerus, naikkan
  `WAJAH_WORKER`.
- RAM acuan lokal: ±350 MB per worker AuraFace (ukur ulang di VPS).
