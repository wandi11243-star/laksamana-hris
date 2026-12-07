# apps/wajah — layanan sidik wajah

Menghitung descriptor wajah di VPS supaya HP kru tidak mengunduh ±24 MB
data model. HP mengirim foto JPEG yang sama dengan yang dikirim ke API;
layanan menjawab descriptor + arah pose + bukti bertanda tangan (S3) yang
diteruskan HP ke `laksamana-api`.

## Endpoint

- `POST /face/v1/sidik` `{foto: base64 JPEG, model: "auraface-v1"}`
  → `200 {descriptor: number[512], arah: "lurus"|"kiri"|"kanan", buktiWajah}`.
  Galat `{"error":{"code","message"}}` (pesan Indonesia): `tidak_ada_wajah`
  (422), `banyak_wajah` (422), `foto_tidak_valid` (422),
  `model_tidak_dikenal` (400), `terlalu_besar` (413), `sibuk` (503),
  `terlalu_sering` (429).
- `GET /face/healthz` → `{ok: true, model, rev}` (tanpa rahasia).

Pipeline (`packages/wajah`): JPEG → 640px → YuNet 320 → tepat satu wajah
→ align 112 → AuraFace v1 → L2 (512 angka), plus `arahWajah` dari landmark
yang sama. Pengenal hanya jalan di sini; HP tidak memuat model pengenal.

Model: YuNet (MIT, OpenCV Zoo) dan AuraFace v1 `glintr100.onnx`
(Apache-2.0, fal/AuraFace-v1 di Hugging Face, boleh komersial). AuraFace
±260 MB tidak masuk git: `node scripts/unduh-model.mjs` mengunduhnya ke
`models/` dan mencocokkan sha256.

`buktiWajah` = `base64url(payload JSON) + "." + base64url(HMAC-SHA256(secret,
byte payload JSON))`, payload `{v:1, kid, model, descriptor, fotoSha256,
iat}` (JSON tanpa spasi, urutan kunci itu; `fotoSha256` = SHA-256 byte
JPEG hasil decode base64). API memakai descriptor dari payload.

## Batas (S10)

Body ≤ 2 MB, JPEG saja (magic bytes), dimensi ≤ 16 MP, satu inferensi per
pekerja; saat penuh permintaan antre (maks 100, tunggu ≤ 15 detik, lewat
itu → 503), rate-limit per IP 300/menit (429; satu Wi-Fi kantor = satu IP).
HP mencoba ulang 503/429 otomatis dua kali (jeda 1,5 dan 3 detik). Foto tidak
disimpan; log hanya durasi + kode hasil.

## Env

| Nama | Wajib | Default | Arti |
|---|---|---|---|
| `HRIS_FACE_SECRET` | ya | — | secret HMAC, sama dengan API; tanpa ini layanan menolak start |
| `HRIS_FACE_KID` | tidak | `utama` | id kunci, ikut di payload |
| `PORT` | tidak | `8080` | port dengar |
| `WAJAH_WORKER` | tidak | `2` | jumlah worker (satu inferensi per worker) |
| `WAJAH_MODEL_DIR` | tidak | `models/` | folder kedua `.onnx` (isi lewat `scripts/unduh-model.mjs`) |

## Lokal

```bash
HRIS_FACE_SECRET=isi-sendiri HRIS_FACE_KID=utama pnpm --filter wajah dev
curl http://127.0.0.1:8080/face/healthz
```

Uji: `pnpm --filter wajah test` (butuh `node scripts/unduh-model.mjs` dulu;
pakai fixture bebas lisensi di `packages/wajah`, bukan foto karyawan).
Build: `pnpm --filter wajah build` → `dist/`, jalan dengan
`pnpm --filter wajah start`.

## Struktur `src/`

- `server.ts`: HTTP (`node:http`) + validasi + rate-limit + semaphore.
- `sidik-node.ts`: adaptor `onnxruntime-node` + sesi sekali saat start.
- `kolam.ts` / `pekerja.ts`: pool `worker_threads` (satu sesi per worker).
- `bukti.ts`: tanda tangan + verifikasi HMAC (verifikasi dipakai tes dan
  dokumentasi kontrak untuk API).
- `main.ts`: baca env, tolak start tanpa secret, dengar PORT.
