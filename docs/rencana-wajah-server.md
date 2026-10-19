# Rencana: pengenal wajah pindah ke VPS dengan bukti bertanda tangan (A3)

Lanjutan dari [rencana-unduh-data.md](rencana-unduh-data.md). Dua PR:
PR 1 di `laksamana-api` (verifikasi bukti, flag transisi), PR 2 di repo ini
(layanan wajah + web lewat layanan). **Owner yang merge** (merge `main` =
deploy PWA ke kru).

## 1. Latar

- Data pengenal wajah ±24,4 MB (ORT wasm 14,2 MB + SFace 9,9 MB) diunduh
  lambat dari server live (gzip ±10,8 MB di kabel, 0,56–0,85 MB/s), dan
  layar Siapkan menahan semua layar kru (gate D2).
- Absen sudah mengunggah `foto` (JPEG 720px q0,7) bersama `descriptor` +
  `model`, jadi layanan bisa menghitung dari foto yang sama.
- Topologi: repo ini di VPS Dokploy (12 core); `laksamana-api` di shared
  hosting cPanel (PHP saja, tanpa ONNX, koneksi keluar dibatasi). cPanel
  tidak pernah menghubungi VPS: HP yang membawa bukti dari VPS ke API.
- Pipeline wajah TS murni kecuali import ORT dan terbukti jalan di Node
  (`onnxruntime-node` + `jpeg-js`).

## 2. Keputusan S1–S12 (final owner, jangan ditafsir ulang)

| # | Topik | Keputusan |
|---|---|---|
| S1 | Tempat hitung | Layanan baru `apps/wajah` (Node + `onnxruntime-node` 1.30.0) memakai ulang kode pipeline yang sama via paket `packages/wajah`. Model YuNet `2026may` + SFace `int8` yang sama, id model tetap `sface-2021dec-int8` |
| S2 | Alur | HP → `POST /face/v1/sidik` di VPS (foto JPEG base64 yang sama persis dengan yang dikirim ke API) → `{descriptor, arah, buktiWajah}` → HP kirim ke API seperti sekarang plus `buktiWajah`. cPanel tidak pernah menghubungi VPS |
| S3 | Bukti | `buktiWajah` = `base64url(payload JSON) + "." + base64url(HMAC-SHA256(secret, byte payload JSON))`. Payload `{v:1, kid, model, descriptor, fotoSha256, iat}` (JSON tanpa spasi, urutan kunci itu; `iat` detik Unix). API memakai descriptor dari payload. Secret `HRIS_FACE_SECRET` (+ `HRIS_FACE_KID`) di `.env` kedua server; API boleh menyimpan dua kunci (rotasi) |
| S4 | Verifikasi API | Tanda tangan cocok, `kid` dikenal, `model` sama dengan field `model`, umur ≤ 120 detik (toleransi jam −30 detik). Endpoint berfoto (`punches`, `faces/me`): `fotoSha256` = SHA-256 byte foto hasil decode base64. `cek`/`tambah` (tanpa foto): tanda tangan + umur cukup |
| S5 | Masa transisi | Env `HRIS_FACE_BUKTI_WAJIB` (default `false`). `false`: bukti valid dipakai, tanpa bukti → perilaku lama, bukti ada tapi tidak valid → `422 bukti_wajah_tidak_valid`. `true`: tanpa bukti valid descriptor dianggap tidak ada (punch MENUNGGU; daftar/cek/tambah 422). Owner membalik flag setelah semua kru memakai versi baru |
| S6 | Daftar 3 pose | Tiap pose ke `/face/v1/sidik` (balikan `arah` dari landmark yang sama). `faces/me` menerima `buktiWajah` array seurutan `descriptors`; foto lurus mengikat bukti pertama |
| S7 | Layanan mati | Absen tetap dikirim tanpa descriptor + alasan wajib → MENUNGGU. Pesan persis: "Pengenal wajah sedang tidak bisa dihubungi. Absen tetap bisa diajukan dengan alasan." Daftar wajah tanpa cadangan: galat + Coba lagi |
| S8 | Unduh data | Gate D2 dicabut, onboarding langsung Daftar Wajah, tidak ada unduhan otomatis. `lib/data`, `sw-data.js`, `/siapkan`, model di `public/` dibiarkan (dipakai `/dev/kalibrasi`, cadangan); bersih-bersih di PR terpisah |
| S9 | Penyajian | Satu origin: `hris.laksamanamuda.id/face/*` ke kontainer layanan (tanpa strip). Tanpa CORS; CSP `connect-src 'self'` cukup |
| S10 | Batas | Body ≤ 2 MB, JPEG saja (magic bytes), ≤ 16 MP, satu inferensi per pekerja (penuh → 503 `sibuk`), rate-limit IP 30/menit (429). Foto tidak disimpan; log hanya durasi + kode |
| S11 | Auth layanan | Tanpa login (VPS tidak bisa memeriksa token Sanctum). Keamanan dari S4: bukti hanya berlaku untuk foto yang ikut dikirim + kedaluwarsa 2 menit |
| S12 | Rilis | API dulu (flag `false`) → layanan di Dokploy → web. Ceklis manual owner ada di body PR |

## 3. Gerbang paritas (angka final, jangan diukur ulang)

Descriptor dari piksel canvas vs dari JPEG 720px q0,7 hasil `jpeg-js`
(jarak cosinus, batas 0,05; ambang cocok 0,637):

| Fixture | Jarak piksel-vs-JPEG |
|---|---|
| obama-a | 0,0165 |
| obama-b | 0,0251 |
| merkel-b | 0,0216 |

Semua vonis sama (obama-a vs obama-b cocok, vs merkel-b tidak, di ketiga
dunia: piksel, JPEG, silang). Cek ORT-web vs `onnxruntime-node` tidak
feasible (paket browser-only); mitigasinya: satu kode pipeline
(`packages/wajah`) dipakai kedua sisi lewat adaptor sesi.

## 4. Yang dikerjakan PR 2 (repo ini)

- `packages/wajah`: `matematika`, `piksel`, `yunet`, `sface`, `arah`
  (murni) + `pipeline.ts` (`embedDariPiksel`/`sidikDariPiksel` menerima
  `PelariSesi` yang di-inject). Tes lama ikut pindah dan hijau.
- `apps/wajah`: `POST /face/v1/sidik`, `GET /face/healthz`, pool
  `worker_threads` (`WAJAH_WORKER`, default 4), Dockerfile multi-stage
  (sha256 model diverifikasi saat build, user non-root), `README.md`,
  `DEPLOY.md`. CI: job `wajah` di `ci.yml` + `deploy-wajah.yml`
  (image `ghcr.io/dwipapap/laksamana-hris-wajah:dev`, webhook
  `DOKPLOY_WAJAH_WEBHOOK_URL`; tanpa secret tetap hijau).
- Web: `lib/sidik.ts` (timeout 15 dtk; galat `layanan_mati`/`wajah`/
  `sibuk`/`terlalu_sering`); `absen.ts`/`daftar.ts` lewat server dengan
  JPEG yang sama; S7 (tanpa descriptor + alasan wajib); S8 (gate D2
  dicabut, `/siapkan` + `/dev/kalibrasi` tetap dibuka langsung); proxy
  dev `/face` → 127.0.0.1:8080; `packages/api` regenerate dari worktree
  API.
- Vektor uji bersama `apps/wajah/src/__fixtures__/vektor-bukti.json`
  (disalin dari `/tmp/vektor-bukti.json`): token literal dipakai di tes
  Node dan (di PR 1) tes Pest supaya kedua sisi sepakat format.

## 5. Alur rilis (S12)

1. Merge PR 1 → deploy API (flag `false`, kompatibel mundur).
2. Aplikasi Dokploy `laksamana-hris-wajah` hidup + `/face/healthz` OK
   (lihat `apps/wajah/DEPLOY.md`).
3. Merge PR 2 di jam sepi.
4. Setelah ±2 minggu tanpa absen `sumber_wajah: klien` di audit: set
   `HRIS_FACE_BUKTI_WAJIB=true`.

## 6. Bersih-bersih lanjutan (PR terpisah, setelah flag wajib stabil)

- Hapus `lib/data`, `sw-data.js`, rute `/siapkan`, model + ORT dari
  `public/` dan precache, bila owner memastikan tidak kembali ke
  on-device. `/dev/kalibrasi` butuh adaptor on-device baru atau ikut
  hapus bila kalibrasi pindah ke layanan.
- Hapus descriptor klien dari payload web (kirim foto + bukti saja)
  setelah flag wajib `true` dan audit bersih.
