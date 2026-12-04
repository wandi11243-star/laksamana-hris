# DESIGN — HRIS

Tampilan HRIS disamakan dengan **Laksamana Office** (`laksamana-office-vue`,
keputusan owner Des 2026): latar paper hangat, kartu putih tanpa garis,
aksen emas, sudut bersahaja. Nilai token ada di
`apps/web/src/gaya/token.css`, satu-satunya tempat warna dan huruf
didefinisikan. [`DESIGN-miro-referensi.md`](DESIGN-miro-referensi.md) adalah
arah lama dan tidak lagi mengikat.

## Warna

| Peran | Token | Nilai |
|---|---|---|
| Latar halaman | `surface` | `#F7F6F4` |
| Sidebar, tombol sekunder | `shell` | `#EFEDE8` |
| Kartu, panel, form | `canvas` | `#FFFFFF` |
| Garis tipis di dalam kartu | `hairline` | `#E7E5E1` |
| Tombol utama, teks emas, fokus | `primary`, `gold-deep` | `#85600F` |
| Garis aksen, batang progres | `gold`, `gold-bright` | `#A9791F`, `#C8961F` |
| Pilihan aktif | `gold-soft` + `gold-deep` | `#F2E9D3` |
| Sukses / peringatan / menunggu / info | `moss-dark` / `coral-dark` / `yellow-dark` / `blue-pressed` | `#187574` / `#600000` / `#746019` / `#2A41B6` |

Nama token tint lama (`teal-light`, `coral-light`, `mint-light`, dst.) tetap
dipakai; isinya sekarang tint tenang, bukan pastel. Status selalu berupa kata,
warna tidak pernah menjadi satu-satunya penanda. Hanya tema terang.

## Huruf

Disimpan sendiri di `apps/web/public/fonts/`, tanpa CDN.

- Teks: Noto Sans, teks dasar 15px, `text-sm` 13px. Isian di HP tetap 16px
  supaya iOS tidak memperbesar halaman.
- Judul, subjudul, dan menu sidebar berhuruf kapital di awal kata (lewat CSS;
  teks sumber tetap kalimat biasa).
- Judul dan angka besar: Plus Jakarta Sans (otomatis di `h1`–`h3`, atau
  `font-display`). Judul halaman memakai `judul-halaman` (24px di HP, 32px di
  desktop).

## Bentuk

- Kartu dan panel `rounded-panel` (16px) dengan `shadow-panel`, tanpa garis
  yang terlihat. Grup di dalam kartu `rounded-xl` (12px).
- Tombol dan isian `rounded-field` (10px). Tombol berhuruf kapital di awal
  kata. Bentuk bulat hanya untuk avatar, titik, sakelar, batang progres, dan
  angka lencana.
- Tag status `rounded-md`.
- Tabel: kepala abu berhuruf kapital kecil.

## Sidebar Kelola

Sama dengan sidebar Office (`komponen/ui/sidebar.tsx`,
`komponen/TataLetakKelola.tsx`):

- Kepala: ikon aplikasi 44px, "Laksamana HRIS" emas, "KELOLA" kapital renggang.
- Grup berjudul kapital abu dengan panah; semua terbuka, lipatan diingat per
  pengguna.
- Menu aktif: kartu putih di atas `shell`, ikon emas. Lencana merah tua.
- Satu layar satu baris. Bagian-bagiannya (Roster, Rekrutmen, Pengaturan)
  tampil sebagai tab di halaman, bukan submenu.
- Kaki: Panduan, lalu inisial, nama, peran, dan tombol keluar (kotak putih
  kecil bergaris, ikon daya). Layar kru dicapai lewat inisial (Profil).
- Tombol menu (tiga garis) di bilah atas menciutkan sidebar jadi rel ikon.
- Menu bawah di HP: latar `gold-soft` untuk yang aktif.

## Tab

- Antarhalaman (`kelasTabHalaman`): jalur putih, yang aktif `gold-soft` dengan
  teks emas, diletakkan di atas judul halaman.
- Pilihan di dalam halaman (`Tabs`, `ToggleGroup`, `kelasSegmen`): jalur abu,
  yang aktif ubin putih dengan teks emas.

## Isian

- Latar putih, garis `hairline-strong`, label tebal. Garis emas saat disorot,
  cincin emas tua saat fokus.
- Tinggi 44px di HP, 36px di desktop (`tinggi-isian`).
- Tanggal, bulan, dan jam memakai pemilih Office (`komponen/ui/isian-waktu.tsx`,
  otomatis lewat `Input type="date" | "month" | "time"`): tanggal ditulis
  lengkap ("Jumat, 4 Desember 2026", ringkas di kolom sempit) dengan kalender;
  bulan dengan kisi 12 bulan dan pindah tahun; jam dengan kolom jam dan menit
  serta kotak ketik. Tombol × ada pada tanggal dan jam yang tidak wajib.

## Memuat

- Pindah halaman: garis emas 3px di atas layar. Bila lebih dari 300ms, layar
  sibuk (ikon aplikasi, batang bergeser, satu baris teks) di atas halaman yang
  diburamkan (`komponen/Proses.tsx`, paling lama 15 detik).
- Saat aplikasi dibuka: splash yang sama di `index.html`.
- Layar di luar alur harian kru dimuat saat pertama dibuka
  (`lib/muat-halaman.ts`).

## Aksesibilitas yang dipertahankan

Sasaran sentuh 44px di HP; `destructive` = teks gelap dengan garis, bukan isian
merah. Ikon: Phosphor (sidebar dan tab memakai gaya garis, seperti Lucide di
Office). Garis isian dan judul grup sidebar mengikuti Office, lebih pucat dari
kontras 3:1 (keputusan owner, Des 2026).
