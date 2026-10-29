# Desain: Kunci Cuti/Izin di Roster (opsi B)

Status: menunggu persetujuan pemilik. Setelah disetujui → tulis implementation plan
via skill writing-plans, lalu eksekusi.

(Lokasi menyimpang dari default skill `docs/superpowers/specs/`: repo ini memakai
`plans/` sebagai indeks rencana — lihat `plans/README.md`.)

## Intent dan why

Roster Kelola hari ini bisa dipakai menandai sel CUTI/IZIN langsung (editor sel,
Isi cepat, drag legenda, API `PUT /hris/roster`), tanpa pengajuan kru, tanpa
approver, tanpa potong saldo. Jalur resmi (pengajuan → approval → tulis sel +
potong saldo) jadi opsional. Tujuan: sel cuti/izin di roster hanya boleh lahir
dari pengajuan yang disetujui; roster kembali ke tugasnya — mengatur jadwal.

## Goals / non-goals / anti-goals

- Goals: (1) stamp manual kode cuti/izin ditolak di API; (2) sel cuti yang
  didukung approval berjalan tidak bisa ditimpa dari roster; (3) UI tidak lagi
  menawarkan kode cuti untuk diisi manual; (4) laporan selisih baca-saja untuk
  membereskan data lama.
- Non-goals: ubah alur pengajuan/approval; ubah definisi shift di master Jadwal;
  migrasi atau hapus data lama otomatis.
- Anti-goals: HR/kepala divisi tetap bisa "meluluskan cuti" lewat roster
  (kegagalan = desain ini gagal meski semua tes hijau).

## Constraints

- Jangan hapus/migrasi data hidup; tulis kode boleh, eksekusi hanya salinan lokal.
- `laksamana-office/` read-only.
- Envelope v1 `ApiResponse`; error baru ikut pola `{error:{code,message,details}}`.
- Jalur approval (`HrisRequestService::writeCells` → `JadwalService::saveCells`
  langsung, jejak `HRIS:`, event `PENGAJUAN`) tidak boleh ikut terkunci.
- OF tetap bisa diisi manual (jadwal libur biasa). Sel OFF dari PH dikenali
  lewat catatan "PH <tgl>".
- Cek backend: `php artisan test tests/Feature/Hris` saja. Frontend:
  `pnpm typecheck && lint && test` di `apps/web`.

## Approaches

- A. Sembunyikan di UI saja — murah tapi API tetap bocor (curl bypass). Ditolak.
- B. Kunci di backend + sembunyikan di UI + laporan selisih — DIPILIH. Menutup
  bypass di tempat yang tidak bisa dielak (API), UI mengikuti, data lama
  dibereskan manusia berbekal laporan.
- C. B dengan masa peringatan dulu — ditolak; stamp manual bukan workflow yang
  perlu dimigrasi, melainkan bypass yang perlu dimatikan.

## Yang diputuskan

1. Himpunan terkunci dari stamp manual: `{CUTI, IZIN, LAIN}` (nama kanonis API;
   CU/IZ/LA hanya singkatan tampilan). OF bebas. — LAIN adalah keputusan saya
   (tidak ada request yang menulisnya; membiarkannya manual = lubang baru
   berkedok "lain-lain"). Konfirmasi pemilik saat review.
2. Guard di `HrisRosterService::simpan()` (loop validasi ±:133-151), dua arah:
   - tulis `t IN {CUTI,IZIN,LAIN}` dari manusia → `422 cuti_tak_bisa_manual`.
   - timpa sel yang didukung approval berjalan (sel CUTI/IZIN, atau sel OFF
     bercatatan PH yang overlap pengajuan DISETUJUI) → `422 cuti_terkunci`
     ("batalkan lewat alur pengajuan").
   - Aman untuk approval: jalur approval tidak lewat `simpan()`.
3. Endpoint baca-saja `GET /hris/roster/selisih-cuti?bulan=&divisi=` (gate HR):
   sel CUTI/IZIN (dan OFF bercatatan PH) tanpa pengajuan DISETUJUI yang overlap
   → `[{user_id, nama, tanggal, kode_roster}]`. Sumber: sel jadwal LEFT JOIN
   `hris_pengajuan` DISETUJUI overlap + event `EDIT_MANUAL` vs `PENGAJUAN`.
4. UI (`Roster.tsx` choke-point `data.shift` ±:141/156): teruskan daftar
   terfilter (tanpa CUTI/IZIN/LAIN) ke `AlatIsi` + `EditorSelRoster` +
   drag-legenda; legenda tetap tampilkan ketiganya dengan lencana
   "via pengajuan". Panel Masalah: ambil laporan selisih saat bulan/divisi
   dimuat (deep-link `targetPeringatan` sudah ada, tanpa perubahan).

## Diserahkan ke builder

- Bentuk respons error 422 persis (ikut `HrisError`/ApiResponse setempat).
- Penamaan label/lencana Indonesia di UI (ikut pola yang ada).
- Tes Pest per guard + 1 tes endpoint selisih; tes vitest filter editor/palet.
- Apakah `GET selisih` perlu paginasi (asumsi: tidak, satu bulan satu divisi).
