# Report 008: Fix authenticated downloads (attached anchor, deferred revoke)

- **Status**: DONE (semua done criteria terpenuhi kecuali pembaruan `plans/README.md` — lihat §5)
- **Branch (worktree `/tmp/opencode/hris-008`)**: `advisor/008-unduh-anchor`
- **Commit**: `cdd8bf8` — `fix(web): unduhan jangkar menempel + revoke ditunda untuk Firefox/Safari`
- **Tidak di-push**, tidak ada PR, tidak ada merge (sesuai rencana).

## 1. Implementasi

**`apps/web/src/lib/unduh.ts` (`unduhTerlindungi`)** — pola lama
(`a.click()` pada jangkar lepas + `URL.revokeObjectURL(url)` sinkron) diganti:

```ts
document.body.appendChild(a);
a.click();
a.remove();
setTimeout(() => URL.revokeObjectURL(url), 0);
```

plus komentar Indonesia kenapa (Firefox/Safari ketat menolak klik jangkar lepas
dan revoke-before-flush; Chrome longgar sehingga bug tersamarkan). `no-store`,
header auth, dan jalur galat tidak diubah. `pratinjauTerlindungi` tidak disentuh.

**`apps/web/src/halaman/Kalibrasi.tsx` (`unduh`, sampel-kalibrasi.json)** — pola
yang sama: URL disimpan di variabel, jangkar ditempel → klik → lepas, revoke
via `setTimeout(..., 0)`, plus komentar merujuk `unduhTerlindungi`.

## 2. Tes — RED / GREEN

Tes baru ditambahkan ke `apps/web/src/lib/unduh.test.ts` yang sudah ada
(sebelumnya hanya menguji `normalkanJalurServer`; helper unduhan memang belum
tercakup — konsisten dengan asumsi rencana). Tiga kasus sesuai rencana, dengan
stub `URL.createObjectURL`/`revokeObjectURL`, fetch semu, dan fake timers:

1. jangkar menempel di DOM saat diklik (spy `HTMLAnchorElement.prototype.click`
   merekam `document.body.contains(this)`; juga menegaskan jangkar dibersihkan
   setelahnya),
2. revoke ditunda (belum dipanggil sinkron setelah `await`, terpanggil dengan
   `'blob:uji'` setelah `advanceTimersByTimeAsync(0)`),
3. jalur galat: 404 → `'Berkas tidak ada.'`, 500 → `'Berkas gagal dimuat.'`,
   tanpa `createObjectURL`/`revokeObjectURL`.

| Perintah (dari worktree root) | Hasil |
|---|---|
| `pnpm --filter web exec vitest run src/lib/unduh.test.ts` **sebelum fix (RED)** | 2 gagal (`menempel`, `ditunda`) \| 3 lolos — bug tereproduksi: revoke terpanggil sinkron dengan `["blob:uji"]` |
| Sama **sesudah fix (GREEN)** | 5/5 lolos |
| `pnpm --filter web exec vitest run` (full suite) | 380 lolos, 2 gagal — keduanya di luar cakupan (lihat §4) |
| `pnpm --filter web exec tsc --noEmit -p tsconfig.json` | exit 0 |
| `pnpm --filter web exec eslint src/lib/unduh.ts src/lib/unduh.test.ts src/halaman/Kalibrasi.tsx --max-warnings 0` | exit 0 |

Catatan: perintah lint di rencana (`eslint apps/web/src/...`) gagal karena
`--filter web` menjalankan eslint dari `apps/web`; path yang benar adalah
`src/...` (isi pemeriksaan identik).

## 3. Berkas berubah (`git show --stat HEAD`)

- `apps/web/src/halaman/Kalibrasi.tsx` (+9/−5 ... total diff: 9 baris berubah)
- `apps/web/src/lib/unduh.test.ts` (+64, blok `describe('unduhTerlindungi')`)
- `apps/web/src/lib/unduh.ts` (+7/−1)

Total: 3 files changed, 75 insertions, 5 deletions.

## 4. Self-review

- Kedua situs unduhan kini append + defer-revoke; tidak ada lagi pola
  `click()`-lepas + revoke sinkron di repo (hanya `pratinjauTerlindungi` yang
  membuat object URL, dan itu memang dikembalikan ke pemanggil untuk di-revoke —
  di luar cakupan sesuai rencana).
- Jangkar selalu `remove()`d sinkron setelah klik; tidak ada penumpukan DOM.
- Pesan galat Indonesia tidak berubah; `cache: 'no-store'` tidak berubah.
- **Kegagalan full suite, diverifikasi bukan milik saya:**
  - `Pengajuan.test.tsx > form ubah shift...` gagal **identik di tree bersih**
    (`git stash` → tetap 1 gagal), jadi pra-ada dan tidak terkait.
  - `Roster.test.tsx > meminta konfirmasi...` gagal sekali di full run, tapi
    **lolos saat dijalankan terisolasi baik dengan maupun tanpa perubahan saya**
    → flaky (durasi 31 dtk, mengarah ke timing/timeout), tidak terkait.

## 5. Penyimpangan dari rencana (satu)

- Done criteria meminta pembaruan `plans/README.md`, tetapi direktori `plans/`
  tidak ada di worktree ini dan brief dispatcher melarang menyentuh
  `/home/.../laksamana-hris` selain membaca brief dan menulis laporan ini.
  Index rencana dibiarkan untuk reviewer/maintainer.

## 6. Concern / tindak lanjut

1. **Verifikasi browser sungguhan belum dilakukan** — tidak ada Firefox/Safari
   di lingkungan ini. Perilaku flush-before-revoke hanya tercakup unit test
   (jsdom); mohon QA manual unduh lampiran di Firefox + Safari sebelum merge.
2. **`Pengajuan.test.tsx` pra-gagal di base `9d59e3d`** — di luar cakupan
   rencana ini, tetapi layak jadi temuan terpisah (bukan flaky: gagal konsisten,
   termasuk di tree bersih).
3. **`Roster.test.tsx` flaky** (±31 dtk saat gagal) — kandidat investigasi
   timeout terpisah.
4. Maintenance note rencana tetap berlaku: unduhan blob baru wajib memakai
   `unduhTerlindungi`; situs Kalibrasi tetap ad-hoc karena blob-nya lokal
   (bukan fetch autentikasi) — disengaja, bukan untuk direfaktor ke helper.
