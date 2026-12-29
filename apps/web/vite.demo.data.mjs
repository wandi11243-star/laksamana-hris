// Sample data for the local demo (vite.demo.config.mjs). Everything here is
// invented: it only lets every screen open without a backend. Shapes follow
// packages/api/src/types.ts.

const jam = 3600000;
const wib = (t = Date.now()) => new Date(t + 7 * jam).toISOString();
export const hari = (n = 0) => wib(Date.now() + n * 24 * jam).slice(0, 10);
const bulanIni = () => hari().slice(0, 7);
const lalu = (n = 0) => Date.now() - n * 24 * jam;

const divisi = [
  { id: 1, kode: 'bar', nama: 'Bar', jenis: 'shift' },
  { id: 2, kode: 'kitchen', nama: 'Kitchen', jenis: 'shift' },
  { id: 3, kode: 'cashier', nama: 'Cashier', jenis: 'shift' },
  { id: 4, kode: 'floor', nama: 'Floor', jenis: 'shift' },
  { id: 5, kode: 'hrd', nama: 'HRD', jenis: 'kantor' },
];

const orang = [
  { id: 'admin-demo', nama: 'Admin Demo', d: 5, jabatan: 'HR Manager', status: 'TETAP', hp: '080000000002', gaji: 6500000, sex: 'L' },
  { id: 'u-budi', nama: 'Budi Demo', d: 1, jabatan: 'Barista', status: 'KONTRAK', hp: '080000000011', gaji: 3600000, sex: 'L' },
  { id: 'u-sari', nama: 'Sari Demo', d: 3, jabatan: 'Kasir', status: 'TETAP', hp: '080000000012', gaji: 3500000, sex: 'P' },
  { id: 'u-eka', nama: 'Eka Demo', d: 4, jabatan: 'Waiter', status: 'PROBATION', hp: '080000000013', gaji: 3200000, sex: 'P' },
  { id: 'u-fajar', nama: 'Fajar Demo', d: 2, jabatan: 'Cook', status: 'KONTRAK', hp: '080000000014', gaji: 4100000, sex: 'L' },
  { id: 'u-doni', nama: 'Doni Demo', d: 2, jabatan: 'Kitchen Helper', status: 'KONTRAK', hp: '080000000015', gaji: 3100000, sex: 'L', keluar: true },
];
const aktif = orang.filter((o) => !o.keluar);
const div = (id) => divisi.find((d) => d.id === id);
const cari = (id) => orang.find((o) => o.id === id) ?? orang[1];

const shiftPagi = { kode: 'PAGI', nama: 'Pagi', warna: '#A9791F', mulai: '09:00', selesai: '17:00', blok: [], libur: false, divisi: [], aktif: true, urutan: 1, terkunci: false };
const shiftSore = { ...shiftPagi, kode: 'SORE', nama: 'Sore', warna: '#2A41B6', mulai: '15:00', selesai: '23:00', urutan: 2 };
const shiftLibur = { ...shiftPagi, kode: 'OFF', nama: 'Libur', warna: '#7A756B', mulai: '', selesai: '', libur: true, urutan: 3 };
const shift = [shiftPagi, shiftSore, shiftLibur];

const lokasi = [{ id: 'L1', nama: 'Laksamana Muda Pekanbaru', lat: 0.5071, lng: 101.4478, radius: 100, aktif: true }];
const kalender = [
  { id: 'K1', tanggal: `${hari().slice(0, 4)}-12-25`, nama: 'Hari Raya Natal', jenis: 'NASIONAL', sumber: 'DEMO' },
  { id: 'K2', tanggal: `${hari().slice(0, 4)}-12-26`, nama: 'Cuti Bersama Natal', jenis: 'CUTI_BERSAMA', sumber: 'DEMO' },
];

const ketukan = (id, o, arah, j, status = 'VALID', alasan = []) => ({
  id, user_id: o.id, nama: o.nama, divisi: div(o.d).nama, tanggal_kerja: hari(), arah, waktu: lalu(0), jam: j, lokasi_id: 'L1',
  jarak_m: alasan.includes('LUAR_AREA') ? 420 : 18, dalam_area: !alasan.includes('LUAR_AREA'), shift_kode: 'PAGI', shift_mulai: '09:00', shift_selesai: '17:00',
  lintas_hari: false, shift_sumber: 'ROSTER', dalam_shift: true, skor_wajah: 0.92, wajah_ok: true, status, alasan_antrean: alasan,
  alasan_kru: alasan.length ? 'Ambil bahan di luar kedai.' : '', diputus_oleh: '', diputus_at: 0, nota: '', berubah: lalu(0), ada_foto: false, foto_url: null,
});

const antrean = () => [ketukan('P1', cari('u-budi'), 'MASUK', '09:07', 'MENUNGGU', ['LUAR_AREA'])];

const pengajuan = () => [
  { id: 'R1', user_id: 'u-sari', nama: 'Sari Demo', jenis: 'CUTI', tgl_mulai: hari(5), tgl_selesai: hari(6), hari: 2, alasan: 'Acara keluarga', ada_lampiran: false, lampiran_nama: null, lampiran_url: null, status: 'MENUNGGU_HRD', diajukan_at: lalu(2), head_oleh: 'Kepala Cashier', head_nota: 'Disetujui kepala', hrd_oleh: '', hrd_nota: '', berubah: lalu(2) },
  { id: 'R2', user_id: 'u-eka', nama: 'Eka Demo', jenis: 'IZIN', tgl_mulai: hari(1), tgl_selesai: hari(1), hari: 1, alasan: 'Urusan kampus', ada_lampiran: false, lampiran_nama: null, lampiran_url: null, status: 'MENUNGGU', diajukan_at: lalu(1), head_oleh: '', head_nota: '', hrd_oleh: '', hrd_nota: '', berubah: lalu(1) },
];

const koreksi = () => [{ id: 'KA1', user_id: 'u-fajar', nama: 'Fajar Demo', divisi: { kode: 'kitchen', nama: 'Kitchen' }, tanggal_kerja: hari(-1), arah: 'PULANG', jam: '17:05', status: 'MENUNGGU', diajukan_oleh: 'Fajar Demo', diajukan_at: lalu(1), diputus_oleh: null, diputus_at: null, berubah: lalu(1) }];
const ubahShift = () => [{ id: 'US1', user_id: 'u-budi', nama: 'Budi Demo', divisi: { kode: 'bar', nama: 'Bar' }, tanggal_kerja: hari(2), shift_lama_kode: 'PAGI', shift_baru_kode: 'SORE', status: 'MENUNGGU', diajukan_oleh: 'Budi Demo', diajukan_at: lalu(1), diputus_oleh: null, diputus_at: null, berubah: lalu(1) }];
const potret = (s) => ({ kode: s.kode, nama: s.nama, mulai: s.mulai, selesai: s.selesai, blok: [], libur: s.libur, m: s.mulai, s: s.selesai, n: s.nama });
const ubahShiftDetail = () => ubahShift().map((u) => ({ ...u, divisi: undefined, shift_lama_kode: undefined, shift_baru_kode: undefined, shift_lama: potret(shiftPagi), shift_baru: potret(shiftSore), terkini: potret(shiftPagi), konflik: false, alasan: 'Tukar jadwal kuliah', catatan: null }));
const perubahanProfil = () => [{ id: 'PP1', user_id: 'u-sari', nama: 'Sari Demo', divisi: 'Cashier', status: 'MENUNGGU', field: ['alamat'], diajukan_oleh: 'Sari Demo', diajukan_at: lalu(3), diputus_oleh: null, diputus_at: null, berubah: lalu(3) }];

const lembur = () => [{ id: 'LB1', user_id: 'u-budi', nama: 'Budi Demo', tanggal: hari(-2), mulai: '17:00', selesai: '19:00', jam: 2, tarif_per_jam: 20000, nominal: 40000, alasan: 'Event malam', pra_setuju: true, dispensasi: false, status: 'MENUNGGU_HR', bulan_run: bulanIni(), disetujui_kepala_oleh: 'Kepala Bar', disetujui_hr_oleh: '', diajukan_at: lalu(2), berubah: lalu(2) }];
const klaim = () => [{ id: 'KL1', user_id: 'u-fajar', nama: 'Fajar Demo', tanggal: hari(-3), kategori: 'parkir', nominal: 25000, struk_nama: '', ada_struk: false, struk_url: null, status: 'MENUNGGU_HR', bulan_run: bulanIni(), plafon: 50000, diajukan_at: lalu(3), berubah: lalu(3) }];

const karyawan = (o) => ({
  user_id: o.id, nama: o.nama, aktif: !o.keluar, tim: div(o.d).nama, divisi: div(o.d), divisi_impor: null,
  jabatan: { id: o.d * 10, nama: o.jabatan, level: 'Staff', level_urutan: 3 }, jabatan_impor: null, atasan_user_id: o.id === 'admin-demo' ? null : 'admin-demo', shift_bawaan: 'PAGI',
  atasan: o.id === 'admin-demo' ? null : { user_id: 'admin-demo', nama: 'Admin Demo', otomatis: false }, status_kerja: o.status, tanggal_gabung: '2025-03-01',
  akhir_percobaan: o.status === 'PROBATION' ? hari(10) : null, akhir_kontrak: o.status === 'KONTRAK' ? hari(25) : null,
  tanggal_keluar: o.keluar ? hari(-40) : null, alasan_keluar: o.keluar ? 'RESIGN' : null, catatan_keluar: null, berubah: lalu(10),
  nik: '1471000000000000', jenis_kelamin: o.sex, tanggal_lahir: '2000-05-12', alamat: 'Pekanbaru', kontak_darurat_nama: 'Keluarga', kontak_darurat_hp: '080000000099', no_hp: o.hp, email: `${o.id}@contoh.test`, tempat_lahir: 'Pekanbaru', agama: 'ISLAM', status_nikah: 'BELUM_KAWIN', golongan_darah: 'O', alamat_ktp: 'Jl. Contoh No. 1, Pekanbaru', bpjs_tk: null, bpjs_kes: '0001234567890',
});

const jabatan = {
  level: [{ id: 1, nama: 'Manager', urutan: 1, aktif: true, berubah: 1 }, { id: 3, nama: 'Staff', urutan: 3, aktif: true, berubah: 1 }],
  jabatan: orang.map((o) => ({ id: o.d * 10, nama: o.jabatan, level_id: 3, level: 'Staff', level_urutan: 3, divisi_id: o.d, urutan: o.d, aktif: true, dipakai: 1, berubah: 1 })),
};
const daftarDivisi = divisi.map((d, i) => ({ ...d, urutan: i + 1, aktif: true, anggota: aktif.filter((o) => o.d === d.id).length, kepala: d.id === 5 ? [{ user_id: 'admin-demo', nama: 'Admin Demo' }] : [], berubah: 1 }));
// Org chart sample: a director, one head per Divisi, and three equal Floor heads sharing a team.
const simpul = (user_id, nama, jabatan, divisi_id, divisi, atasan_user_id, extra = {}) => ({ user_id, nama, jabatan, level_urutan: 1, divisi_id, divisi, atasan_user_id, atasan_otomatis: false, kepala: false, ...extra });
const kepalaDemo = (id, nama, jabatan, d, divisi) => simpul(id, nama, jabatan, d, divisi, 'howandi', { kepala: true, level_urutan: 4 });
const timDemo = (d, divisi, atasan, jabatan, nama) => nama.map((n, i) => simpul(`${divisi}-${i}`, n, jabatan, d, divisi, atasan, { atasan_otomatis: true }));
const bagan = [
  simpul('howandi', 'Howandi Chandra', 'Director', 1, 'Office', null, { level_urutan: 9 }),
  simpul('office-1', 'Cindy Juliawati', 'Finance', 1, 'Office', 'howandi'),
  simpul('office-2', 'M. Rizki Arfan', 'HRD', 1, 'Office', 'howandi'),
  kepalaDemo('arif', 'Arif Rahman Harefa', 'Head Barista', 2, 'Bar'),
  kepalaDemo('adit', 'Aditya Setiadi', 'Head Chef', 3, 'Kitchen'),
  kepalaDemo('safri', 'Safriandi', 'Senior Cashier', 4, 'Cashier'),
  kepalaDemo('mella', 'Mella Chairunnissa', 'Senior Captain', 5, 'Floor'),
  kepalaDemo('rizki', 'Rizki Kesuma', 'Senior Captain', 5, 'Floor'),
  kepalaDemo('devi', 'Sri Devi Syafitri', 'Captain Floor', 5, 'Floor'),
  ...timDemo(2, 'Bar', 'arif', 'Barista', ['Nabila', 'Welsa']),
  ...timDemo(3, 'Kitchen', 'adit', 'Cook', ['Sahdan', 'Pascal', 'Zaky']),
  ...timDemo(4, 'Cashier', 'safri', 'Cashier', ['Faila', 'Gita']),
  ...timDemo(5, 'Floor', 'mella', 'Waiter', ['Gresya', 'Indah', 'Azmi', 'Marsya', 'Fadli', 'Prima', 'Yasmin', 'Lina']),
  ...timDemo(5, 'Floor', 'mella', 'Cleaning Staff', ['Ayu Nita', 'Epa Naibaho']).map((n) => ({ ...n, user_id: `clean-${n.nama}` })),
];

const saldoSatu = { PH: { saldo: 2, hangus_dekat: [] }, CUTI: { saldo: 8, jatah_tahunan: 12 } };

function rekap(bulan) {
  const jumlah = new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5)), 0)).getUTCDate();
  const tanggal = Array.from({ length: jumlah }, (_, i) => `${bulan}-${String(i + 1).padStart(2, '0')}`);
  const baris = aktif.map((o, n) => {
    const isi = {};
    const total = { hadir: 0, telat: 0, tidak_lengkap: 0, alfa: 0, cuti: 0, ph: 0, izin: 0, izin_dibayar: 0, izin_tak_dibayar: 0, luar_masa: 0, libur: 0, belum_dijadwalkan: 0, akan_datang: 0, telat_menit: 0 };
    tanggal.forEach((t, i) => {
      const status = t > hari() ? 'AKAN_DATANG' : (i + n) % 7 === 0 ? 'LIBUR' : (i + n) % 11 === 3 ? 'TELAT' : 'HADIR';
      const kerja = status === 'HADIR' || status === 'TELAT';
      isi[t] = { status, shift: kerja ? 'PAGI' : null, masuk: kerja ? (status === 'TELAT' ? '09:14' : '08:55') : null, pulang: kerja ? '17:03' : null, telat_menit: status === 'TELAT' ? 14 : 0 };
      total[{ HADIR: 'hadir', TELAT: 'telat', LIBUR: 'libur', AKAN_DATANG: 'akan_datang' }[status]] += 1;
      if (status === 'TELAT') total.telat_menit += 14;
    });
    return { user_id: o.id, nama: o.nama, divisi_id: String(o.d), divisi: div(o.d).nama, jabatan: o.jabatan, hari: isi, total };
  });
  return { bulan, terkunci: false, dikunci_oleh: null, dikunci_at: null, tanggal, baris };
}

const strukturGaji = (o) => ({ user_id: o.id, nama: o.nama, pokok: o.gaji, tunjangan: [{ nama: 'Jabatan', nominal: 250000, kena_pajak: true, kena_bpjs: true }, { nama: 'Transport', nominal: 300000, kena_pajak: true, kena_bpjs: false }], bank_nama: 'BCA', bank_no: '1234567890', npwp: '', ptkp: 'TK/0', probation: o.status === 'PROBATION' });

function slip(o, bulan) {
  const thp = o.gaji + 550000 - 120000;
  return {
    bulan, user_id: o.id, nama: o.nama, bank_nama: 'BCA', bank_no: '1234567890', pokok: o.gaji, tunjangan_jabatan: 250000, transport_makan: 300000, tunjangan_kehadiran: 0, komponen: [],
    lembur_jam: 0, lembur: 0, thr: 0, rapel: 0, tunjangan_pajak: 0, klaim: 0, bruto_pajak: o.gaji + 550000, upah_bpjs: o.gaji, pph_ter: 0,
    bpjs_karyawan: { kesehatan: 36000, jht: 72000, jp: 12000, total: 120000 }, bpjs_perusahaan: { kesehatan: 144000, jht: 133000, jp: 72000, jkk: 9000, jkm: 11000, total: 369000 },
    denda_telat: 0, denda_alpa: 0, thp, hadir: 22, hari_kerja: 26, hari_dibayar: 26, telat_kali: 1, alpa_hari: 0, sumber_hadir: 'absensi', rincian_hadir: {}, uang_makan: 0, hari_makan: 22,
    masa_kerja_bulan: 20, versi_pengaturan: 1, tambahan: [], potongan_lain: [], total_tambahan: 0, total_potongan_lain: 0, jabatan: o.jabatan, divisi: div(o.d).nama,
  };
}

function run(bulan) {
  const baris = aktif.map((o) => slip(o, bulan));
  return {
    bulan, status: 'DRAF', sidik_draf: 'demo', disetujui_finance: false, disetujui_finance_oleh: '', catatan_finance: '', kunci_oleh: '', baris,
    total_thp: baris.reduce((n, b) => n + b.thp, 0), jumlah_baris: baris.length, hadir_otomatis: true, persetujuan: { hr: null, finance: null, owner: null }, peran_saya: ['hr', 'finance', 'owner'],
    prasyarat: [], peringatan: { tanpa_struktur: [], pergantian_gaji: [] }, draf_berubah: false, masukan: { baris: [], hari_raya: '' }, keluar_bulan_ini: [], pencairan_cuti: [],
  };
}

function laporan(bulan) {
  const baris = aktif.map((o) => ({ user_id: o.id, nama: o.nama, divisi: div(o.d).nama, total: slip(o, bulan).thp }));
  return { bulan, divisi: null, baris, jumlah_orang: baris.length, total: baris.reduce((n, b) => n + b.total, 0) };
}

// Wage approvals of the demo, shared by the admin and the DW login (shift id => {at, oleh}).
export const upahSetujuDemo = new Map();

/** The one demo shift of a week; the DW's "Upah" reads the same id. */
export const idShiftUpahDemo = (senin) => `UH-${senin}`;

function upahHarian(senin) {
  const sampai = new Date(Date.parse(`${senin}T00:00:00Z`) + 6 * 24 * jam).toISOString().slice(0, 10);
  const id = idShiftUpahDemo(senin);
  const setuju = upahSetujuDemo.get(id) ?? null;
  const rincian = [{ id, tgl: senin, m: '09:00', s: '17:00', divisi: 'floor', posisi: 'Waiter', jam: 8, tarif: 20000, tambahan: 0, upah: 160000, hadir: 'HADIR', dibayar: true, upah_setuju: setuju, upah_terlihat: setuju !== null }];
  return {
    senin, sampai, boleh_tandai: true, jam_dasar: 8, tambahan_panjang: 0, tarif_kosong: [],
    ringkasan: { orang: 1, transfer: 1, shift: 1, total: 160000, sudah_transfer: 0, sisa: 160000, alfa: 0, belum_dikonfirmasi: 0 },
    tujuan: [{ kunci: 'DW1', jenis: 'BANK', bank: 'BCA', nomor: '9876543210', atas_nama: 'Rani Demo', lengkap: true, total: 160000, shift: 1, lunas: null, orang: [{ dw_id: 'DW1', nama: 'Rani Demo', shift: 1, jam: 8, total: 160000, alfa: 0, belum: 0, rincian }] }],
  };
}

const settings = {
  awalMenit: 120, toleransiTelat: 10, akurasiMaks: 100, pulangLewatMenit: 180, tanpaShiftBoleh: true, hr: ['admin-demo'], finance: [], jatahCuti: 12, kpiInputAktif: true, perhatianTelatMenit: 15, perhatianPulangMenit: 60, koreksiMaksHari: 7,
  rekrutmenPenyetuju: ['admin-demo'], rekrutmenRetensiBulan: 12, rekrutmenTag: ['Barista', 'Kitchen'], rekrutmenAlasanTolak: ['Belum sesuai kriteria', 'Jadwal tidak cocok'], rekrutmenLokasiWawancara: 'Kantor Laksamana Muda',
  rekrutmenBatasHari: { BARU: 1, DISARING: 2, INTERVIEW: 4, DITAWARI: 3 }, rekrutmenTargetHari: 21, rekrutmenTargetLevel: { CREW: 14, STAFF: 21, LEAD: 30, MANAGER: 45 },
};

const permintaan = [{ id: 'PM1', level: 'CREW', mendesak: true, divisi: '1', divisi_nama: 'Bar', lowongan_status: 'BUKA', posisi: 'Barista', jumlah: 1, jenis: 'TAMBAHAN', jenis_kerja: 'KARYAWAN', alasan: 'Outlet makin ramai', dibutuhkan_tgl: hari(20), kualifikasi: 'Pengalaman 1 tahun', status: 'DISETUJUI', pemohon_id: 'admin-demo', jumlah_final: 1, alasan_ubah: '', berubah: lalu(5), ditunda: false, ditunda_sejak: null, ditunda_alasan: '', jeda_hari: 0, lama: { menunggu_persetujuan: 2, proses_hr: 24, menunggu_mulai: 0, total: 26, target: 14, lewat: true, sisa: -10, selesai: false }, pemenuhan: { label: 'SEDANG_DICARI', terisi: 0, jumlah: 1, mulai_kerja: null } },
  { id: 'PM2', level: 'LEAD', mendesak: false, divisi: '2', divisi_nama: 'Kitchen', lowongan_status: 'BUKA', posisi: 'Cook', jumlah: 2, jenis: 'PENGGANTI', jenis_kerja: 'KARYAWAN', alasan: 'Dua orang resign', dibutuhkan_tgl: hari(30), kualifikasi: '', status: 'DISETUJUI', pemohon_id: 'admin-demo', jumlah_final: 2, alasan_ubah: '', berubah: lalu(5), ditunda: true, ditunda_sejak: lalu(3), ditunda_alasan: 'Anggaran belum turun', jeda_hari: 2, lama: { menunggu_persetujuan: 1, proses_hr: 9, menunggu_mulai: 0, total: 10, target: 21, lewat: false, sisa: 12, selesai: false }, pemenuhan: { label: 'SEDANG_DICARI', terisi: 0, jumlah: 2, mulai_kerja: null } }];
const ringkasanTahap = { BARU: 1, DISARING: 0, INTERVIEW: 1, DITAWARI: 0, DITERIMA: 0, DITOLAK: 0, MUNDUR: 0 };
const lowongan = [{ id: 'LW1', permintaan_id: 'PM1', posisi: 'Barista', divisi: '1', divisi_nama: 'Bar', jenis_kerja: 'KARYAWAN', jumlah: 1, kriteria: 'Ramah dan teliti', status: 'BUKA', berubah: lalu(4), hitung: ringkasanTahap, diterima: 0, asal_hitung: {}, terbit_at: hari(-4), tutup_tgl: hari(20) }];
const lamaran = [
  { id: 'LM1', hari_di_tahap: 1, batas_hari: 1, status_sla: 'batas', kandidat_id: 'KD1', nama: 'Gita Contoh', lowongan_id: 'LW1', posisi: 'Barista', divisi: '1', divisi_nama: 'Bar', jenis_kerja: 'KARYAWAN', tahap: 'BARU', sumber: 'WEBSITE', ada_cv: false, dibuat: lalu(1), berubah: lalu(1), aksi: 'SARING', jadwal_berikut: null },
  { id: 'LM2', hari_di_tahap: 6, batas_hari: 4, status_sla: 'lewat', kandidat_id: 'KD2', nama: 'Hadi Contoh', lowongan_id: 'LW1', posisi: 'Barista', divisi: '1', divisi_nama: 'Bar', jenis_kerja: 'KARYAWAN', tahap: 'INTERVIEW', sumber: 'WA', ada_cv: false, dibuat: lalu(3), berubah: lalu(2), aksi: 'LIHAT_JADWAL', jadwal_berikut: { id: 'W1', mulai_at: Date.now() + 24 * jam, jenis: 'WAWANCARA', status: 'TERJADWAL' } },
];
const calon = (id, nama, tahap, hariDi, batas, aksi, o = {}) => ({ id, hari_di_tahap: hariDi, batas_hari: batas, status_sla: batas == null ? null : hariDi > batas ? 'lewat' : hariDi === batas ? 'batas' : 'ok', kandidat_id: `K${id}`, nama, lowongan_id: 'LW1', posisi: 'Barista', divisi: '1', divisi_nama: 'Bar', jenis_kerja: 'KARYAWAN', tahap, sumber: 'WA', ada_cv: false, dibuat: lalu(hariDi + 1), berubah: lalu(1), aksi, jadwal_berikut: null, ...o });
lamaran.push(
  calon('LM3', 'Nadia Rahmawati', 'BARU', 0, 1, 'SARING', { ada_cv: true, cocok: 100 }),
  calon('LM4', 'Bagas Wicaksono', 'BARU', 0, 1, 'SARING', { ada_cv: true, cocok: 33 }),
  calon('LM5', 'Putri Maharani', 'DISARING', 3, 2, 'PANGGIL', { ada_cv: true, cocok: 67 }),
  calon('LM6', 'Fajar Nugroho', 'DISARING', 1, 2, 'PANGGIL'),
  calon('LM7', 'Dimas Saputra', 'INTERVIEW', 2, 4, 'LIHAT_JADWAL', { jadwal_berikut: { id: 'W2', mulai_at: Date.now() + 2 * 24 * jam, jenis: 'WAWANCARA', status: 'TERJADWAL' } }),
  calon('LM8', 'Salsa Nabila', 'DITAWARI', 3, 3, 'CATAT_JAWABAN'),
  calon('LM9', 'Tiara Kusuma', 'DITERIMA', 0, null, 'JADIKAN_KARYAWAN'),
);

const pengumuman = [{ id: 'PG1', judul: 'Briefing mingguan', cuplikan: 'Briefing tim hari Senin pukul 09.00.', status: 'published', semua: true, divisi_ids: [], divisi_nama: [], author_id: 'admin-demo', author_name: 'Admin Demo', created_at: `${hari(-1)}T09:00:00+07:00`, published_at: `${hari(-1)}T09:00:00+07:00`, updated_at: `${hari(-1)}T09:00:00+07:00`, berubah: lalu(1) }];

const profil = (o) => ({ user_id: o.id, nama: o.nama, aktif: true, tim: div(o.d).nama, divisi: { id: String(o.d), kode: div(o.d).kode, nama: div(o.d).nama }, jabatan: { id: String(o.d * 10), nama: o.jabatan }, status_kerja: o.status, kontak: { email: `${o.id}@contoh.test`, no_hp: o.hp, alamat: 'Pekanbaru', kontak_darurat_nama: 'Keluarga', kontak_darurat_hp: '080000000099' }, editable_fields: ['email', 'no_hp', 'alamat'], revisi_profil: '1', pengajuan_aktif: null });

function timRoster(dari) {
  const mulai = dari || hari();
  const daftar = Array.from({ length: 7 }, (_, i) => {
    const tanggal = new Date(Date.parse(`${mulai}T00:00:00Z`) + i * 24 * jam).toISOString().slice(0, 10);
    const kru = aktif.map((o, n) => ({ user_id: o.id, nama: o.nama, jabatan: o.jabatan, divisi: { kode: div(o.d).kode, nama: div(o.d).nama }, milik_sendiri: o.id === 'admin-demo', status: 'DIJADWALKAN', shift: { ...(n % 2 ? shiftSore : shiftPagi), lintas_hari: false } }));
    return { tanggal, kru, jumlah: { dijadwalkan: kru.length, tidak_masuk: 0, belum_diatur: 0 } };
  });
  return { dari: mulai, sampai: daftar[6].tanggal, divisi: '', hari: daftar, masalah: [] };
}

const jenisIzin = ['Sakit', 'Keperluan keluarga', 'Menikah'].map((nama, i) => ({ id: `IZ${i + 1}`, nama, dibayar: i !== 1, batas_dibayar_hari: null, tanpa_kepala: false, bukti_rahasia: i === 0, bukti_galeri: true, mundur_koreksi: i === 0, wajib_bukti: i === 0, aktif: true, urutan: i + 1, berubah: 1 }));
const aturanRoster = { maksBeruntun: 6, jedaMin: 8 };

function rosterBulan(bulan, kode) {
  const d = divisi.find((x) => x.kode === kode || String(x.id) === kode) ?? divisi[0];
  const jumlah = new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5)), 0)).getUTCDate();
  const tanggal = Array.from({ length: jumlah }, (_, i) => `${bulan}-${String(i + 1).padStart(2, '0')}`);
  const kru = aktif.filter((o) => o.d === d.id);
  const sel = kru.flatMap((o, n) => tanggal.map((t, i) => {
    const pilih = (i + n) % 7 === 0 ? shiftLibur : (i + n) % 2 ? shiftSore : shiftPagi;
    return { u: o.id, d: t, t: pilih.kode, m: pilih.mulai, s: pilih.selesai, n: pilih.nama };
  }));
  return { bulan, divisi: d.kode, hari: tanggal, kru: kru.map((o) => ({ user_id: o.id, nama: o.nama, jabatan: o.jabatan })), sel, shift, aturan: aturanRoster, bolehDivisi: null, berubah: 1 };
}

const halaman = (data, extra = {}) => ({ data, meta: { total: data.length, page: 1, per_page: 20, halaman: 1, per_halaman: 20, ...extra } });
const isi = (data) => ({ data });

// Access log of personal data: one row per kind of action the API records.
const jejakAkses = () => {
  const hp = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36';
  const laptop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
  const baris = (menitLalu, aksi, label, lain) => ({ waktu: Date.now() - menitLalu * 60000, oleh: 'Admin Demo', aksi, label, tentang: '', tentang_nama: '', jumlah: null, bulan: null, ip: '192.0.2.10', perangkat: laptop, ...lain });
  return [
    baris(4, 'profil_karyawan', 'Membuka profil karyawan', { tentang: 'u-budi', tentang_nama: 'Budi Demo', perangkat: hp }),
    baris(9, 'daftar_karyawan', 'Membuka daftar karyawan (NIK, alamat, kontak)', { jumlah: 6, perangkat: hp }),
    baris(70, 'struktur_gaji', 'Membuka struktur gaji (rekening, NPWP)', { tentang: 'u-sari', tentang_nama: 'Sari Demo' }),
    baris(95, 'struktur_gaji_semua', 'Membuka struktur gaji semua karyawan', { jumlah: 6 }),
    baris(1500, 'unduh_bank', 'Mengunduh file transfer bank', { bulan: bulanIni() }),
    baris(1510, 'unduh_gaji', 'Mengunduh rekap gaji (Excel)', { bulan: bulanIni() }),
  ];
};

/**
 * The demo answer for one GET: {data, meta?}, or undefined when the demo has
 * nothing for that path.
 */
export function contohKelola(path, q) {
  return halamankan(contohPenuh(path, q), q);
}

/** Cuts one page out of a list answer, with the totals each screen reads from meta. */
export function halamankan(jawab, q) {
  if (!jawab || !q.has('page')) return jawab;
  const page = Number(q.get('page')) || 1;
  const per = Number(q.get('per_page')) || 20;
  const potong = (baris) => baris.slice((page - 1) * per, page * per);
  const d = jawab.data;
  const kunci = Array.isArray(d) ? null : ['baris', 'kru', 'divisi', 'tujuan'].find((k) => Array.isArray(d?.[k]));
  if (!Array.isArray(d) && !kunci) return jawab;
  let semua = kunci ? d[kunci] : d;
  const meta = {};
  if (kunci === 'divisi') {
    if (q.get('divisi')) semua = semua.filter((x) => x.kode === q.get('divisi'));
    meta.belum = semua.filter((x) => !x.selesai && x.sel_wajib > 0).length;
  }
  if (kunci === 'tujuan') {
    meta.semua = semua.length;
    meta.per_jenis = {};
    for (const t of semua) meta.per_jenis[t.jenis] = (meta.per_jenis[t.jenis] ?? 0) + 1;
    if (q.get('jenis')) semua = semua.filter((t) => t.jenis === q.get('jenis').toUpperCase());
  }
  // A payroll run also says who is in it and which columns it uses.
  if (kunci === 'baris' && d.sidik_draf) {
    meta.kru = semua.map((b) => ({ user_id: b.user_id, nama: b.nama }));
    meta.kolom = { komponen: [], tunjangan_jabatan: true, transport_makan: true, tunjangan_kehadiran: false, uang_makan: false, lembur: false, thr: false, klaim: false, rapel: false, pajak: false, bpjs: true, bonus: false, potongan_lain: false, denda: false, tanpa_jadwal: 0, talenta: false };
  }
  let data = kunci ? { ...d, [kunci]: potong(semua) } : potong(semua);
  // The roster grid sends the cells of its page, plus coverage over everyone.
  if (kunci === 'kru' && d.sel) {
    const ids = new Set(data.kru.map((x) => x.user_id));
    const cakupan = {};
    for (const x of d.sel) (cakupan[x.d] ??= {})[x.t] = (cakupan[x.d]?.[x.t] ?? 0) + 1;
    data = { ...data, sel: d.sel.filter((x) => ids.has(x.u)), urutan: d.kru.map((x) => x.user_id), cakupan };
  }
  return { data, meta: { ...meta, ...jawab.meta, total: semua.length, page, per_page: per } };
}

function contohPenuh(path, q) {
  const bulan = q.get('bulan') ?? bulanIni();
  const status = q.get('status');
  const saring = (daftar) => (status ? daftar.filter((x) => status.split(',').includes(x.status)) : daftar);
  const tetap = {
    '/hris/kelola/keputusan/jumlah': () => isi({ absen: 1, koreksi: 1, pengajuan: 2, ubah: 1, profil: 1, lembur: 1, klaim: 1, dw_dadakan: 0, dw_koreksi: 0, total: 8 }),
    '/hris/queue': () => isi(antrean()),
    '/hris/requests': () => halaman(saring(pengajuan())),
    '/hris/kelola/koreksi-absen': () => halaman(saring(koreksi()), { menunggu_hr: koreksi() }),
    '/hris/kelola/perubahan-profil': () => halaman(saring(perubahanProfil())),
    '/hris/tim/ubah-shift': () => isi(ubahShiftDetail()),
    '/hris/tim/koreksi-absen': () => isi([]),
    '/hris/tim/persetujuan': () => isi({ ubah_shift: ubahShift(), koreksi: koreksi(), pengajuan: pengajuan() }),
    '/hris/tim/divisi': () => isi(divisi.map((d) => ({ id: String(d.id), kode: d.kode, nama: d.nama, jenis: d.jenis }))),
    '/hris/tim/roster': () => isi(timRoster(q.get('dari'))),
    '/hris/lembur': () => isi(lembur()),
    '/hris/lembur/saya': () => isi([]),
    '/hris/klaim': () => isi(klaim()),
    '/hris/klaim/saya': () => isi([]),
    '/hris/kelola/dasbor/tim': () => isi({ per_tanggal: hari(), divisi: null, jenis: 'SEMUA', pilihan_divisi: divisi.map((d) => ({ kode: d.kode, nama: d.nama })), aktif: { total: 6, karyawan: 5, pekerja_harian: 1 }, gender: [{ kunci: 'L', label: 'Laki-laki', jumlah: 3 }, { kunci: 'P', label: 'Perempuan', jumlah: 3 }], lama_kerja: { kelompok: [{ kunci: '1-2', label: '1 sampai 2 tahun', jumlah: 5 }], rata_rata_bulan: 18 }, job_level: [{ kunci: 'staff', label: 'Staff', jumlah: 4 }, { kunci: 'manager', label: 'Manager', jumlah: 1 }], status_kerja: [{ kunci: 'TETAP', label: 'Tetap', jumlah: 2 }, { kunci: 'KONTRAK', label: 'Kontrak', jumlah: 2 }, { kunci: 'PROBATION', label: 'Percobaan', jumlah: 1 }], peringatan: [] }),
    '/hris/kelola/karyawan': () => isi(orang.map(karyawan)),
    '/hris/kelola/direktori': () => {
      const cari = (q.get('q') ?? '').toLowerCase();
      const semua = orang.map(karyawan).filter((k) => k.nama.toLowerCase().includes(cari));
      const page = Number(q.get('page')) || 1;
      const per = Number(q.get('per_page')) || 20;
      return {
        data: semua.slice((page - 1) * per, page * per).map((k) => ({ karyawan: k, dw: null })),
        meta: { total: semua.length, total_karyawan: semua.length, total_dw: 0, page, per_page: per, ringkasan: { karyawan_aktif: semua.length, dw_aktif: 0, lengkapi: 0, kontrak: 0, percobaan: 0, wajah: 0 } },
      };
    },
    '/hris/kelola/jejak-akses': () => halaman(jejakAkses(), { page: 1, per_page: 25, total: jejakAkses().length }),
    '/hris/kelola/karyawan-calon': () => isi([]),
    '/hris/kelola/divisi': () => isi(daftarDivisi),
    '/hris/kelola/jabatan': () => isi(jabatan),
    '/hris/kelola/struktur': () => isi(bagan),
    '/hris/kelola/delegasi': () => isi([]),
    '/hris/kelola/shift': () => isi(shift),
    '/hris/kelola/roster/ringkasan': () => isi({ bulan, mulai: `${bulan}-01`, tenggat: `${bulan}-25`, terkunci: false, divisi: daftarDivisi.slice(0, 4).map((d) => ({ divisi_id: String(d.id), divisi: d.nama, kode: d.kode, kepala: d.kepala, kru: d.anggota, sel_wajib: d.anggota * 30, sel_terisi: d.anggota * 24, persen: 80, sel_kosong: d.anggota * 6, simpan_terakhir: { at: lalu(1), oleh: 'Admin Demo' }, selesai: null, peringatan: 0 })) }),
    '/hris/kelola/roster/riwayat': () => ({ data: { event: [], menunggu_hr: ubahShift() }, meta: { total: 0, page: 1, per_page: 20 } }),
    '/hris/kelola/roster/aktivitas': () => ({ data: { simpan: [{ id: 'S1', waktu: lalu(1), aktor: 'Admin Demo', aktor_user_id: 'admin-demo', peran: 'HR', divisi: ['Bar'], tanggal_dari: hari(), tanggal_sampai: hari(6), jumlah_isi: 12, jumlah_hapus: 0, jumlah_berubah: 2, catatan: null }] }, meta: { total: 1, page: 1, per_page: 20 } }),
    '/hris/kelola/rekap': () => isi(rekap(bulan)),
    '/hris/kelola/roster-impor': () => halaman([]),
    '/hris/balances': () => isi(aktif.map((o) => ({ user_id: o.id, nama: o.nama, ...saldoSatu }))),
    '/hris/balances/me': () => isi(saldoSatu),
    '/hris/pengguna': () => isi({ pengguna: orang.map((o) => ({ id: o.id, nama: o.nama, divisi: div(o.d).nama })) }),
    '/hris/faces': () => isi(aktif.slice(0, 3).map((o) => ({ user_id: o.id, nama: o.nama, model: 'demo', consent_at: hari(-90), dibuat_oleh: 'Admin Demo', ada_foto: false, version: 1, jumlah_descriptor: 3 }))),
    '/hris/settings': () => isi(settings),
    '/hris/izin-jenis': () => isi(jenisIzin),
    '/hris/izin-policy/preview': () => isi({ jenis: q.get('jenis') ?? 'CUTI', hari: 4, tahapan: [{ urutan: 1, peran: 'KEPALA_DIVISI', aturan: 'SATU_CUKUP', min_hari: null }, { urutan: 2, peran: 'HR', aturan: 'SATU_CUKUP', min_hari: null }] }),
    '/hris/roster': () => isi(rosterBulan(bulan, q.get('divisi') ?? 'bar')),
    '/hris/roster/aturan': () => isi(aturanRoster),
    '/hris/roster/rekap': () => {
      const r = rosterBulan(bulan, q.get('divisi') ?? 'bar');
      return isi({ bulan, divisi: r.divisi, shift, kru: r.kru.map((k) => {
        const sel = r.sel.filter((x) => x.u === k.user_id);
        const per = {};
        for (const x of sel) per[x.t] = (per[x.t] ?? 0) + 1;
        return { ...k, per_shift: per, hari_kerja: sel.length - (per.OFF ?? 0), hari_libur: per.OFF ?? 0, kosong: 0 };
      }) });
    },
    '/hris/roster/selisih-cuti': () => isi([]),
    '/hris/payroll/struktur/massal': () => {
      const semua = aktif.map((o) => ({ karyawan: { user_id: o.id, nama: o.nama, divisi: div(o.d).nama, jabatan: o.jabatan }, struktur: strukturGaji(o) }));
      const cari = (q.get('q') ?? '').toLowerCase();
      const rows = q.get('belum') === '1' ? [] : semua.filter((b) => b.karyawan.nama.toLowerCase().includes(cari));
      return { data: rows, meta: { semua: semua.length, belum: 0 } };
    },
    '/hris/me/kontrak': () => isi([]),
    '/hris/locations': () => isi(lokasi),
    '/hris/calendar': () => isi(kalender),
    '/hris/payroll/pengaturan': () => isi({ versi: 1, hariKerjaSebulan: 26, tarifLemburJam: 20000 }),
    '/hris/payroll/pengaturan/kru': () => isi({ tarifLemburJam: 20000, maksLemburJamHari: 4, overtimeLeaveJam: 8, overtimeLeaveBerlakuBulan: 3, plafonKlaim: { BBM: 200000, parkir: 50000, ATK: 100000, medis: 500000, dinas: 750000 } }),
    '/hris/payroll/struktur/semua': () => isi(aktif.map(strukturGaji)),
    '/hris/payroll/struktur': () => isi(strukturGaji(cari(q.get('user_id')))),
    '/hris/payroll/laporan': () => isi(laporan(bulan)),
    '/hris/slip': () => isi(slip(cari(q.get('user_id') ?? 'admin-demo'), bulan)),
    '/hris/karir/ringkas': () => isi({ lamaran_baru: 1 }),
    '/hris/permintaan': () => isi(permintaan),
    '/hris/rekrutmen/buffer': () => isi({
      total: 3, retensi_bulan: 12, di_bawah_target: 3,
      stok: [
        { posisi: 'Kasir', siap: 0, target: 1, dibutuhkan: false },
        { posisi: 'Server', siap: 0, target: 3, dibutuhkan: true },
        { posisi: 'Cook', siap: 1, target: 2, dibutuhkan: true },
        { posisi: 'Barista', siap: 2, target: 2, dibutuhkan: true },
      ],
      kelompok: [
        { posisi: 'Barista', jenis_kerja: 'KARYAWAN', jumlah: 2, kandidat: [
          { id: 'KD7', nama: 'Rina Contoh', hp_samar: '0812-****-4410', domisili: 'Depok', tag: ['Barista Berpengalaman'], alasan: 'KUOTA', kesimpulan: 'LANJUT', lamaran_id: 'LM7', terakhir_aktif_at: Date.now() - 86400000, hapus_setelah: '2027-10-01' },
          { id: 'KD8', nama: 'Tono Contoh', hp_samar: '0813-****-7720', domisili: 'Bekasi', tag: [], alasan: 'MUNDUR', kesimpulan: null, lamaran_id: 'LM8', terakhir_aktif_at: Date.now() - 5 * 86400000, hapus_setelah: '2027-09-12' },
        ] },
        { posisi: 'Cook', jenis_kerja: 'KARYAWAN', jumlah: 1, kandidat: [
          { id: 'KD9', nama: 'Sari Contoh', hp_samar: '0857-****-1203', domisili: 'Jakarta Selatan', tag: ['Kitchen'], alasan: 'KUOTA', kesimpulan: 'PERTIMBANGKAN', lamaran_id: 'LM9', terakhir_aktif_at: Date.now() - 9 * 86400000, hapus_setelah: '2027-09-01' },
        ] },
      ],
    }),
    '/hris/rekrutmen/dasbor': () => isi({
      kartu: { orang_dibutuhkan: 3, kandidat_proses: 6, buffer_siap: 3, rata_proses_hr: 12.5, rata_contoh: 4, rata_bulan: 6, perlu_ditindak: 3 },
      berjalan: [
        { id: 'PM1', posisi: 'Barista', divisi_nama: 'Bar', level: 'CREW', mendesak: true, ditunda: false, jumlah: 1, terisi: 0, lowongan_status: 'BUKA', tahap: { BARU: 2, DISARING: 1, INTERVIEW: 1, DITAWARI: 0, DITERIMA: 0 }, proses_hr: 24, target: 14, lewat: true },
        { id: 'PM2', posisi: 'Cook', divisi_nama: 'Kitchen', level: 'LEAD', mendesak: false, ditunda: true, jumlah: 2, terisi: 1, lowongan_status: 'BUKA', tahap: { BARU: 0, DISARING: 1, INTERVIEW: 0, DITAWARI: 1, DITERIMA: 1 }, proses_hr: 9, target: 30, lewat: false },
      ],
      perlu_ditindak: [
        { jenis: 'PROSES_LEWAT_TARGET', ref: 'PM1', teks: 'Mencari Barista sudah lewat 10 hari dari target 14 hari.' },
        { jenis: 'PERMINTAAN_BARU', ref: 'PM3', teks: 'Permintaan Kasir menunggu pemeriksaan HR sejak 2 hari lalu.' },
        { jenis: 'LAMARAN_LEWAT_BATAS', ref: 'LM1', teks: 'Gita Contoh (Barista) lewat 2 hari di tahap Baru.' },
      ],
    }),
    '/hris/permintaan/divisi': () => isi(divisi.map((d) => ({ id: String(d.id), nama: d.nama }))),
    '/hris/lowongan': () => isi(lowongan),
    '/hris/lamaran': () => { const dipilih = q.get('tahap') ? lamaran.filter((l) => l.tahap === q.get('tahap')) : lamaran; return ({ data: dipilih, meta: { total: dipilih.length, halaman: 1, per_halaman: 20, ringkasan: { per_tahap: Object.fromEntries(Object.keys(ringkasanTahap).map((t) => [t, lamaran.filter((l) => l.tahap === t).length])), aktif: lamaran.length - 1, selesai: 1, diterima: 1, jumlah: 2 } } }); },
    '/hris/kandidat': () => halaman([{ id: 'KD3', nama: 'Intan Contoh', hp_samar: '0800••••003', domisili: 'Pekanbaru', catatan: null, tag: ['Barista'], sumber_awal: 'WA', terakhir_aktif_at: lalu(30), hapus_setelah: null, berubah: lalu(30), jumlah_lamaran: 1, lamaran_terakhir: { posisi: 'Barista', tahap: 'DITOLAK', tanggal: hari(-30) } }]),
    '/hris/rekrutmen/jadwal': () => isi([{ id: 'W1', lamaran_id: 'LM2', jenis: 'WAWANCARA', mulai_at: Date.now() + 24 * jam, lokasi: 'Kantor Laksamana Muda', status: 'TERJADWAL', nama: 'Hadi Contoh', posisi: 'Barista', lewat: false }]),
    '/hris/coordination': () => isi([{ id: 'T1', judul: 'Perbaiki lampu bar', dariDivisi: 'Bar', keDivisi: 'HRD', pemohon: 'Budi Demo', pelaksana: 'admin-demo', pelaksana_nama: 'Admin Demo', status: 'BARU', prioritas: 'NORMAL', tenggat: hari(3), proyek: '', detail: 'Lampu di meja racik mati.', berubah: lalu(1) }]),
    '/hris/pelanggaran': () => isi([{ id: 'PL1', user_id: 'u-eka', nama: 'Eka Demo', tanggal: hari(-8), jenis: 'Terlambat berulang', tingkat: 'RINGAN', sp_ke: 0, keterangan: 'Teguran lisan', status: 'AKTIF', dibuat_oleh: 'Admin Demo', berubah: lalu(8) }]),
    '/hris/onboarding': () => isi([]),
    '/hris/onboarding/templates': () => isi([{ id: 'OT1', divisi: 'Bar', langkah: [{ kunci: 'seragam', judul: 'Terima seragam', tenggat_hari: 1 }, { kunci: 'sop', judul: 'Baca SOP bar', tenggat_hari: 3 }], program_akademi_id: null }]),
    '/hris/kpi': () => isi({ divisi: q.get('divisi') ?? 'Bar', bulan, skor: 86, kelengkapan: 1, item: [{ id: 'KP1', nama: 'Kecepatan saji', target: 90, arah: 'NAIK', bobot: 100, sumber: 'MANUAL', nilai: 86, capaian: 95 }] }),
    '/hris/skor': () => isi({ bulan, formula: { versi: 1, berlaku_dari: `${bulan}-01`, komponen: { kehadiran: 60, kpi: 40 } }, skor: aktif.map((o, i) => ({ user_id: o.id, nama: o.nama, bulan, formula_versi: 1, komponen: { kehadiran: { bobot: 60, skor: 90 - i, kelengkapan: 1 }, kpi: { bobot: 40, skor: 85 - i, kelengkapan: 1 } }, skor: 88 - i, kelengkapan: 1, terkunci: false, diranking: true })) }),
    '/hris/skor/formula': () => isi({ versi: 1, berlaku_dari: `${bulan}-01`, komponen: { kehadiran: 60, kpi: 40 } }),
    '/hris/pengumuman': () => isi(pengumuman),
    '/hris/pengumuman/options': () => isi({ bolehAturHak: true, global: true, divisi: divisi.map((d) => ({ id: String(d.id), nama: d.nama })), pengguna: orang.map((o) => ({ id: o.id, nama: o.nama })), grant: [] }),
    '/hris/direktori': () => isi(aktif.map((o) => ({ id: o.id, nama: o.nama, jabatan: o.jabatan, divisi: div(o.d).nama }))),
    '/hris/dw/dadakan': () => isi([]),
    '/hris/dw/koreksi': () => isi([]),
    '/hris/dw/DW1/akun': () => isi({ ada: true, status: 'AKTIF', principal_id: 'dw:DW1', login: '080000000001', aktif: true, wajah_terdaftar: true }),
    '/hris/me/jadwal': () => isi(Array.from({ length: 7 }, (_, i) => ({ tanggal: hari(i), kode: 'PAGI', nama: 'Pagi', warna: '#A9791F', mulai: '09:00', selesai: '17:00', blok: [], libur: false }))),
    '/hris/me/profile': () => isi(profil(cari('admin-demo'))),
    '/hris/me/profile-change-requests': () => isi([]),
    '/hris/riwayat': () => isi({ bulan, dari: `${bulan}-01`, sampai: hari(), rosterTakTerbaca: false, lokasi, ringkasan: { terlambat: 0, pulang_awal: 0, absen: 0, tidak_clock_in: 0, hadir: 1, menunggu: 0, terjadwal: 1 }, hari: [{ tanggal: hari(), jenis: 'kerja', masuk: ketukan('P2', cari('admin-demo'), 'MASUK', '08:55'), pulang: null, tanpaMasuk: false, kalender: null, shift: { kode: 'PAGI', mulai: '09:00', selesai: '17:00', lintas_hari: false, sumber: 'ROSTER', libur: 0 } }] }),
    '/hris/punches': () => isi({ dari: q.get('dari') ?? hari(), sampai: q.get('sampai') ?? hari(), ketukan: [ketukan('P2', cari('admin-demo'), 'MASUK', '08:55')] }),
    '/jadwal/shifts': () => isi({ dari: hari(-30), sampai: hari(7), rows: [{ u: 'admin-demo', d: 'HRD', t: hari(), m: '09:00', s: '17:00', libur: 0 }] }),
    '/dw/schedule': () => isi({ rows: [{ id: 'J1', dwId: 'DW1', nama: 'Rani Demo', divisi: 'floor', posisi: 'Waiter', tgl: hari(), m: '09:00', s: '17:00', hadir: '' }] }),
  };
  if (Object.hasOwn(tetap, path)) return tetap[path]();

  const th = /^\/hris\/payroll\/tahun\/(\d{4})$/.exec(path);
  if (th) {
    const bulan = Array.from({ length: 12 }, (_, n) => ({ bulan: `${th[1]}-${String(n + 1).padStart(2, '0')}`, status: n < 10 ? 'TERKUNCI' : n === 10 ? 'DRAF' : 'BELUM',
      jumlah_orang: n < 10 ? 50 : null, total_thp: n < 10 ? 110000000 + n * 1250000 : null, dari_talenta: n < 10 }));
    return isi({ tahun: Number(th[1]), bulan, total_thp: bulan.reduce((t, b) => t + (b.total_thp ?? 0), 0) });
  }
  let c = /^\/hris\/payroll\/run\/(\d{4}-\d{2})$/.exec(path);
  if (c) return isi(run(c[1]));
  c = /^\/hris\/upah-harian\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  if (c) return isi(upahHarian(c[1]));
  if (/^\/hris\/payroll\/struktur\/[^/]+\/perubahan$/.test(path)) return isi([]);
  c = /^\/hris\/kelola\/karyawan\/([^/]+)(\/[a-z-]+)?$/.exec(path);
  if (c) {
    const o = cari(decodeURIComponent(c[1]));
    if (!c[2]) return isi({ ...karyawan(o), bawahan: [], riwayat: [], shift_lama: null });
    if (c[2] === '/kontrak') return { data: [], meta: { aktif_id: null, pkwt_total_hari: 0, pkwt_mendekati_batas: false, pkwt_lewat_batas: false } };
    return isi([]);
  }
  return undefined;
}

/** POSTs that only calculate, so the demo may answer them. */
export function hitungContoh(path, badan) {
  if (path !== '/hris/payroll/struktur/simulasi') return undefined;
  const pokok = Number(badan?.pokok) || 0;
  const tunjangan = Array.isArray(badan?.tunjangan) ? badan.tunjangan : [];
  const kotor = tunjangan.reduce((n, t) => n + (Number(t.nominal) || 0), pokok);
  const bpjs = { kesehatan: Math.round(pokok * 0.01), jht: Math.round(pokok * 0.02), jp: Math.round(pokok * 0.01) };
  const total = bpjs.kesehatan + bpjs.jht + bpjs.jp;
  return {
    komponen: [{ kode: 'pokok', nama: 'Gaji pokok', nilai: pokok }, ...tunjangan.map((t) => ({ kode: t.kode ?? t.nama, nama: t.nama, nilai: Number(t.nominal) || 0 }))],
    tarif_harian: null, uang_makan: 0, potongan: { denda_telat: 0, denda_alpa: 0, bpjs_karyawan: { ...bpjs, total }, pph_ter: 0, total }, total_potongan: total, thp: kotor - total,
  };
}
