// Invented recruitment data for the local demo; names and numbers are not real.
// Shapes follow packages/api/src/types.ts.

const HARI = 86400000;
const lalu = (n) => Date.now() - n * HARI;
const tgl = (n) => new Date(Date.now() + n * HARI + 7 * 3600000).toISOString().slice(0, 10);
const lama = (menunggu, hr, target = 21) => ({
  menunggu_persetujuan: menunggu, proses_hr: hr, menunggu_mulai: 0, total: menunggu + hr, target, lewat: hr > target, sisa: target - hr, selesai: false,
});

const dasar = {
  jenis: 'TAMBAHAN', jenis_kerja: 'KARYAWAN', pemohon_id: 'mella', pemohon_nama: 'Mella Chairunnissa', jumlah_final: null, alasan_ubah: '', biaya_per_orang: null,
  hr_oleh: '', hr_at: 0, hr_nota: '', penyetuju_oleh: '', penyetuju_at: 0, penyetuju_nota: '', berubah: 1, ditunda: false, ditunda_sejak: null, ditunda_alasan: '', jeda_hari: 0, mendesak: false,
};
const permintaan = () => [
  { ...dasar, id: 'PM1', divisi: 'floor', divisi_nama: 'Floor', posisi: 'Server', jumlah: 2, jumlah_final: 2, alasan: 'Tambahan shift malam', dibutuhkan_tgl: tgl(20), level: 'CREW',
    kualifikasi: 'Ramah dan komunikatif\nTerbiasa kerja shift\nPengalaman minimal 1 tahun', status: 'DISETUJUI', lowongan_status: 'BUKA', dibuat: lalu(9), hr_oleh: 'M. Rizki Arfan', hr_at: lalu(7),
    pemenuhan: { label: 'SEDANG_DICARI', terisi: 0, jumlah: 2, mulai_kerja: null }, lama: lama(2, 7, 14) },
  { ...dasar, id: 'PM2', divisi: 'floor', divisi_nama: 'Floor', posisi: 'Captain Floor', jumlah: 2, alasan: 'Proyek / outlet baru', dibutuhkan_tgl: tgl(34), level: 'LEAD', mendesak: true,
    kualifikasi: 'Ramah dan komunikatif\nBisa bahasa Inggris dasar\nPernah memimpin tim', status: 'MENUNGGU_SETUJU', hr_oleh: 'M. Rizki Arfan', hr_at: lalu(1), lowongan_status: null, dibuat: lalu(2),
    pemenuhan: { label: 'SEDANG_DICARI', terisi: 0, jumlah: 2, mulai_kerja: null }, lama: lama(2, 0, 30) },
  { ...dasar, id: 'PM3', divisi: 'bar', divisi_nama: 'Bar', posisi: 'Barista', jumlah: 1, jenis: 'PENGGANTI', alasan: 'Pengganti yang keluar', pemohon_id: 'arif', pemohon_nama: 'Arif Rahman Harefa', dibutuhkan_tgl: tgl(12), level: 'CREW',
    kualifikasi: 'Paham espresso dan latte art', status: 'MENUNGGU_HR', lowongan_status: null, dibuat: lalu(1),
    pemenuhan: { label: 'SEDANG_DICARI', terisi: 0, jumlah: 1, mulai_kerja: null }, lama: lama(1, 0, 14) },
];
const lowongan = () => [
  { id: 'LW1', permintaan_id: 'PM1', posisi: 'Server', divisi: 'floor', divisi_nama: 'Floor', jenis_kerja: 'KARYAWAN', jumlah: 2, biaya_per_orang: null, status: 'BUKA', berubah: 1, diterima: 0,
    deskripsi: 'Menyambut dan mengantar tamu\nMencatat pesanan\nMenjaga kebersihan area makan', kriteria: 'Komunikasi\nPelayanan tamu\nUpselling\nPengalaman 1 tahun', hitung: { BARU: 2, DISARING: 2, INTERVIEW: 1, DITAWARI: 0, DITERIMA: 0, DITOLAK: 0, MUNDUR: 0 } },
];

const AKSI = { BARU: 'SARING', DISARING: 'PANGGIL', INTERVIEW: 'CATAT_HASIL', DITAWARI: 'CATAT_JAWABAN', DITERIMA: 'JADIKAN_KARYAWAN' };
const BATAS = { BARU: 1, DISARING: 2, INTERVIEW: 4, DITAWARI: 3 };
const URUTAN = ['BARU', 'DISARING', 'INTERVIEW', 'DITAWARI', 'DITERIMA'];
const versi = {};
const orang = [
  ['LM1', 'Putri Maharani', 'DISARING', 4, 64, [100, 33, 60], 'MEDSOS', 'SMA/SMK', 0],
  ['LM2', 'Fajar Nugroho', 'DISARING', 2, 78, [100, 67, 67], 'WA', 'SMA/SMK', 2],
  ['LM3', 'Gilang Ramadhan', 'BARU', 2, null, null, 'DATANG', null, null],
  ['LM4', 'Nadia Rahmawati', 'BARU', 1, 89, [100, 67, 100], 'RUJUKAN', 'D3', 3],
  ['LM5', 'Dimas Saputra', 'INTERVIEW', 3, 78, [100, 33, 100], 'WA', 'S1', 1],
];
const baris = ([id, nama, tahap, hari, cocok, , sumber]) => ({
  id, kandidat_id: `K-${id}`, nama, lowongan_id: 'LW1', posisi: 'Server', divisi: 'floor', divisi_nama: 'Floor', jenis_kerja: 'KARYAWAN', tahap, sumber, ada_cv: cocok !== null, cocok,
  dibuat: lalu(hari + 1), berubah: versi[id] ?? 1, aksi: AKSI[tahap], jadwal_berikut: null, konversi: 'BELUM', hari_di_tahap: hari, batas_hari: BATAS[tahap],
  status_sla: hari > BATAS[tahap] ? 'lewat' : hari === BATAS[tahap] ? 'batas' : 'ok',
});
function detail(o) {
  const [id, nama, tahap, hari, cocok, rincian, sumber, pendidikan, tahun] = o;
  const i = URUTAN.indexOf(tahap);
  return {
    ...baris(o), permintaan_id: 'PM1', lowongan_status: 'BUKA', catatan: '', alasan_tolak: null, alasan_catatan: null, cv_nama: cocok === null ? null : 'cv-contoh.pdf', cv_jenis: cocok === null ? null : 'PDF', diputus_at: null,
    cocok: cocok === null ? null : { persen: cocok, ditemukan: ['komunikasi'], belum: ['pelayanan tamu', 'upselling'], rincian: ['POSISI', 'KEAHLIAN', 'PENGALAMAN'].map((bagian, n) => ({ bagian, persen: rincian[n] })) },
    profil_cv: cocok === null ? null : { pendidikan, pengalaman_tahun: tahun },
    kandidat: { id: `K-${id}`, nama, hp: `+6281200001${id.slice(2).padStart(3, '0')}`, hp_samar: '0812 •••• 1000', email: `${nama.toLowerCase().replace(' ', '.')}@contoh.id`, domisili: 'Pekanbaru', catatan: null, tag: ['Komunikasi'], sumber_awal: sumber, terakhir_aktif_at: lalu(hari), hapus_setelah: null, berubah: 1 },
    wawancara: tahap !== 'INTERVIEW' ? [] : [
      { id: 'WW2', lamaran_id: id, jenis: 'COBA_KERJA', mulai_at: lalu(0.1), lokasi: 'Laksamana Muda Pekanbaru', yang_dibawa: null, status: 'TERJADWAL', wa_dibuka_at: null, kriteria: [{ label: 'Kerja sama', skor: null }, { label: 'Kecepatan', skor: null }], catatan: null, kesimpulan: null, dinilai_oleh: null, dinilai_at: null, batal_catatan: null, berubah: 1 },
      { id: 'WW1', lamaran_id: id, jenis: 'WAWANCARA', mulai_at: lalu(2), lokasi: 'Kantor', yang_dibawa: null, status: 'HADIR', wa_dibuka_at: null, kriteria: [{ label: 'Sikap', skor: 5 }, { label: 'Komunikasi', skor: 4 }], catatan: 'Tenang dan jelas saat menjawab.', kesimpulan: 'LANJUT', dinilai_oleh: 'M. Rizki Arfan', dinilai_at: lalu(2), batal_catatan: null, berubah: 1 },
    ],
    penawaran: [], persetujuan: [], lamaran_lain: [], konversi: { status: 'BELUM', user_id: null, onboarding_id: null, dw_pekerja_id: null },
    riwayat: URUTAN.slice(0, i + 1).map((ke, n) => ({ dari: n ? URUTAN[n - 1] : '', ke, alasan: null, catatan: null, oleh: 'M. Rizki Arfan', waktu: lalu(hari + (i - n)) })).reverse(),
  };
}

/** Stage moves, kept in memory until the demo restarts; same rules as the API. undefined = not handled here. */
export function pindahContoh(path, body) {
  const c = /^\/hris\/lamaran\/([^/]+)\/tahap$/.exec(path);
  const o = c && orang.find((x) => x[0] === c[1]);
  if (!o) return undefined;
  const [id, , dari] = o;
  if (body?.berubah !== (versi[id] ?? 1)) return { galat: [409, 'conflict', 'Data ini baru saja diubah orang lain. Muat ulang lalu coba lagi.'] };
  if (URUTAN.includes(body.tahap) && URUTAN.indexOf(body.tahap) <= URUTAN.indexOf(dari)) return { galat: [422, 'validation_failed', 'Tahap lamaran hanya bisa maju.'] };
  o[2] = body.tahap;
  o[3] = 0;
  versi[id] = (versi[id] ?? 1) + 1;
  return { data: detail(o) };
}

/** GET answers for the recruitment screens; undefined = not handled here. */
export function contohRekrutmen(path, q) {
  if (path === '/hris/permintaan') return { data: permintaan() };
  if (path === '/hris/lowongan') return { data: lowongan() };
  if (path === '/hris/rekrutmen/jadwal' || path === '/hris/karir/undangan') return { data: [] };
  if (path === '/hris/lamaran') {
    const tahap = q.get('tahap');
    const semua = orang.map(baris);
    const data = semua.filter((l) => !tahap || l.tahap === tahap);
    const per_tahap = Object.fromEntries([...URUTAN, 'DITOLAK', 'MUNDUR'].map((t) => [t, semua.filter((l) => l.tahap === t).length]));
    return { data, meta: { total: data.length, halaman: 1, per_halaman: 50, ringkasan: { per_tahap, aktif: semua.length, selesai: 0 } } };
  }
  const c = /^\/hris\/lamaran\/([^/]+)$/.exec(path);
  const o = c && orang.find((x) => x[0] === c[1]);
  return o ? { data: detail(o) } : undefined;
}
