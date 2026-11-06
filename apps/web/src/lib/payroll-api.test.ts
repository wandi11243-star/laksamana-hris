import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bacaRun,
  jadwalkanPerubahanGaji,
  kirimKlaim,
  muatLaporan,
  muatPengaturan,
  muatPerubahanGaji,
  muatSlip,
  petakanSlip,
  petakanStruktur,
  putuskanLembur,
  riwayatLemburSaya,
  simpanPengaturan,
  simpanPergantianGaji,
  simpanStruktur,
  simpanStrukturMassal,
  simulasiStruktur,
  susunRun,
} from './payroll-api';

type Rute = (url: string, init?: RequestInit) => unknown;

function pasang(rute: Rute) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const isi = rute(String(url), init);
    if (isi instanceof Response) return isi;
    return new Response(JSON.stringify({ data: isi }), { status: 200 });
  });
  global.fetch = f as never;
  return f;
}

function panggilan(f: ReturnType<typeof pasang>, i = 0) {
  const [url, init] = f.mock.calls[i] as [string, RequestInit];
  return { url, metode: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined };
}

beforeEach(() => {
  localStorage.setItem('hris_token', 'tes');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pengaturan', () => {
  it('memetakan plafon per kategori dan pembulatan server', async () => {
    pasang(() => ({ versi: 4, pembulatan: 'satuan', plafonKlaim: { BBM: 500000, parkir: 200000 } }));
    const p = await muatPengaturan();
    expect(p.versi).toBe(4);
    expect(p.pembulatan).toBe('tanpa');
    expect(p.plafonKlaim).toEqual({ bbm: 500000, parkir: 200000, atk: 0, medis: 0, dinas: 0 });
  });

  it('plafon angka tunggal berlaku untuk semua kategori', async () => {
    pasang(() => ({ versi: 1, plafonKlaim: 300000 }));
    expect((await muatPengaturan()).plafonKlaim.medis).toBe(300000);
  });

  it('simpan sebagian hanya mengirim kunci yang diubah, dengan nama kategori server', async () => {
    const f = pasang(() => ({ versi: 5 }));
    await simpanPengaturan({ plafonKlaim: { bbm: 1, parkir: 2, atk: 3, medis: 4, dinas: 5 } });
    const c = panggilan(f);
    expect(c.metode).toBe('PUT');
    expect(c.url).toContain('/hris/payroll/pengaturan');
    expect(c.body).toEqual({ plafonKlaim: { BBM: 1, parkir: 2, ATK: 3, medis: 4, dinas: 5 } });
  });

  it('memetakan komponenGaji dengan dibayar_saat ke dibayarSaat dan toleran data lama', async () => {
    // Toleran data lama tanpa komponenGaji
    pasang(() => ({ versi: 1 }));
    const lama = await muatPengaturan();
    expect(lama.komponenGaji?.length).toBe(6);
    expect(lama.komponenGaji?.[0]?.kode).toBe('jabatan');

    // Data baru dengan dibayar_saat
    pasang(() => ({
      versi: 2,
      komponenGaji: [
        { kode: 'kesehatan', nama: 'TJ Kesehatan', aktif: true, dibayar_saat: ['cuti', 'ph'] },
        { kode: 'kerajinan', nama: 'TJ Kerajinan', aktif: false, dibayar_saat: [] },
      ],
    }));
    const baru = await muatPengaturan();
    expect(baru.komponenGaji).toEqual([
      { kode: 'kesehatan', nama: 'TJ Kesehatan', aktif: true, dibayarSaat: ['cuti', 'ph'] },
      { kode: 'kerajinan', nama: 'TJ Kerajinan', aktif: false, dibayarSaat: [] },
    ]);
  });

  it('simpan komponenGaji mengubah dibayarSaat menjadi dibayar_saat ke server', async () => {
    const f = pasang(() => ({ versi: 3 }));
    await simpanPengaturan({
      komponenGaji: [
        { kode: 'kesehatan', nama: 'TJ Kesehatan', aktif: true, dibayarSaat: ['cuti', 'ph', 'izin_dibayar'] },
      ],
    });
    const c = panggilan(f);
    expect(c.metode).toBe('PUT');
    expect(c.body.komponenGaji).toEqual([
      { kode: 'kesehatan', nama: 'TJ Kesehatan', aktif: true, dibayar_saat: ['cuti', 'ph', 'izin_dibayar'] },
    ]);
  });
});

describe('lembur dan klaim', () => {
  it('riwayat memetakan status server', async () => {
    pasang(() => [{ id: 'a', tanggal: '2026-11-05', jam: 2, nominal: 20000, status: 'MENUNGGU_HR', nama: 'Kru', bulan_run: '2026-11' }]);
    const [r] = await riwayatLemburSaya();
    expect(r).toMatchObject({ id: 'a', status: 'menunggu-hr', oleh: 'Kru', bulan: '2026-11', nominal: 20000 });
  });

  it('penolakan mengirim nota ke tahap yang benar', async () => {
    const f = pasang(() => ({ id: 'a', status: 'DITOLAK' }));
    await putuskanLembur('a', false, 'hr', ' jadwal batal ');
    const c = panggilan(f);
    expect(c.url).toContain('/hris/lembur/a/hr');
    expect(c.body).toEqual({ status: 'DITOLAK', nota: 'jadwal batal' });
  });

  it('kategori klaim dikirim dengan ejaan server beserta struk dan memetakan adaStruk', async () => {
    const f = pasang(() => ({ id: 'k', kategori: 'BBM', status: 'MENUNGGU_KEPALA', ada_struk: true }));
    const hasil = await kirimKlaim({ tanggal: '2026-11-05', kategori: 'bbm', nominal: 1000, struk: 'Zm90bw==', struk_nama: 's.png', idempotency_key: 'x' });
    expect(panggilan(f).body).toMatchObject({ kategori: 'BBM', struk: 'Zm90bw==', struk_nama: 's.png' });
    expect(hasil.kategori).toBe('bbm');
    expect(hasil.adaStruk).toBe(true);
  });
});

describe('run', () => {
  it('membaca lewat GET, bukan susun', async () => {
    const f = pasang(() => ({
      bulan: '2026-11', status: 'BELUM', baris: [{ user_id: 'u1', nama: 'Kru', hadir: 26, hari_kerja: 26, masa_kerja_bulan: 12, thp: 3000000 }],
      total_thp: 3000000, draf_berubah: false, masukan: { baris: [], hari_raya: '' },
    }));
    const run = await bacaRun('2026-11');
    const c = panggilan(f);
    expect(c.metode).toBe('GET');
    expect(c.url).toMatch(/\/hris\/payroll\/run\/2026-11$/);
    expect(run.status).toBe('BELUM');
    expect(run.baris[0]).toMatchObject({ kru: 'u1', hadir: 26, masaKerja: 12, sumberHadir: 'absensi', hariMakan: 0 });
  });

  it('susun mengirim baris kehadiran', async () => {
    const f = pasang(() => ({ bulan: '2026-11', status: 'DRAF' }));
    await susunRun('2026-11', { hari_raya: null, baris: [{ user_id: 'u1', hadir: 20, hari_kerja: 26 }] });
    const c = panggilan(f);
    expect(c.url).toContain('/hris/payroll/run/2026-11/susun');
    expect(c.body.baris[0].hadir).toBe(20);
  });

  it('bacaRun membawa komponen pada baris', async () => {
    pasang(() => ({
      bulan: '2026-11',
      status: 'DRAF',
      baris: [
        {
          user_id: 'u1',
          nama: 'Kru',
          komponen: [{ kode: 'kerajinan', nama: 'TJ Kerajinan', nilai: 100000 }],
        },
      ],
      total_thp: 100000,
      draf_berubah: false,
      masukan: { baris: [], hari_raya: '' },
    }));
    const run = await bacaRun('2026-11');
    expect(run.baris[0]?.komponen).toEqual([{ kode: 'kerajinan', nama: 'TJ Kerajinan', nilai: 100000 }]);
  });
});

describe('slip dan laporan', () => {
  it('slip kosong saat bulan belum terkunci', async () => {
    pasang(() => null);
    expect(await muatSlip('2026-11')).toBeNull();
  });

  it('slip kru lain memakai user_id saat dibuka HR', async () => {
    const f = pasang(() => null);
    await muatSlip('2026-11', 'u9');
    expect(panggilan(f).url).toContain('/hris/slip?bulan=2026-11&user_id=u9');
  });

  it('laporan bulan belum terkunci berarti kosong, bukan galat', async () => {
    pasang(() => new Response(JSON.stringify({ error: { code: 'run_belum_terkunci', message: 'x' } }), { status: 409 }));
    expect(await muatLaporan('2026-11')).toBeNull();
  });

  it('petakanSlip memetakan komponen jika ada dan kosong jika tidak ada', () => {
    const slipAda = petakanSlip({
      user_id: 'u1',
      pokok: 3000000,
      komponen: [{ kode: 'kesehatan', nama: 'TJ Kesehatan', nilai: 250000 }],
    } as never);
    expect(slipAda.komponen).toEqual([{ kode: 'kesehatan', nama: 'TJ Kesehatan', nilai: 250000 }]);

    const slipKosong = petakanSlip({ user_id: 'u2', pokok: 2000000 } as never);
    expect(slipKosong.komponen).toEqual([]);
  });
});

describe('struktur', () => {
  it('kategori TER mengikuti PTKP', () => {
    expect(petakanStruktur({ pokok: 1, tunjangan: [], ptkp: 'K/3' } as never).struktur.kategoriTer).toBe('C');
  });

  it('petakanStruktur menyediakan tunjangan apa adanya dari server dan struktur lama', () => {
    const hasil = petakanStruktur({
      pokok: 3000000,
      tunjangan: [
        { kode: 'kesehatan', nama: 'TJ Kesehatan', nominal: 250000, kena_pajak: true, kena_bpjs: false },
        { kode: 'makan', nama: 'Uang Makan', nominal: 0, tarif_harian: 25000, kena_pajak: false, kena_bpjs: false },
        { nama: 'Tunjangan Lama', nominal: 150000, kena_pajak: true, kena_bpjs: true },
      ],
      ptkp: 'TK/0',
    } as never);

    expect(hasil.tunjangan).toEqual([
      { kode: 'kesehatan', nama: 'TJ Kesehatan', nominal: 250000, kenaPajak: true, kenaBpjs: false },
      { kode: 'makan', nama: 'Uang Makan', nominal: 0, tarifHarian: 25000, kenaPajak: false, kenaBpjs: false },
      { nama: 'Tunjangan Lama', nominal: 150000, kenaPajak: true, kenaBpjs: true },
    ]);
    expect(hasil.struktur.pokok).toBe(3000000);
    expect(hasil.struktur.kategoriTer).toBe('A');
  });

  it('simpanStruktur mengirim tunjangan berkode dan mempertahankan baris tanpa kode', async () => {
    const f = pasang(() => ({ pokok: 3000000, tunjangan: [] }));
    await simpanStruktur(
      'u1',
      {
        pokok: 3000000,
        tunjangan: [
          { kode: 'kerajinan', nama: 'TJ Kerajinan', nominal: 100000, kenaPajak: true, kenaBpjs: true },
          { kode: 'makan', nama: 'Uang makan', nominal: 0, tarifHarian: 20000, kenaPajak: false, kenaBpjs: false },
          { nama: 'Tunjangan Lama', nominal: 50000, kenaPajak: true, kenaBpjs: true },
        ],
      },
      { bank: 'BCA', rekening: '123', npwp: '', ptkp: 'TK/0', probation: false },
    );
    const c = panggilan(f);
    expect(c.metode).toBe('PUT');
    expect(c.url).toContain('/hris/payroll/struktur/u1');
    expect(c.body.tunjangan).toEqual([
      { kode: 'kerajinan', nama: 'TJ Kerajinan', nominal: 100000, kena_pajak: true, kena_bpjs: true },
      { kode: 'makan', nama: 'Uang makan', nominal: 0, tarif_harian: 20000, kena_pajak: false, kena_bpjs: false },
      { nama: 'Tunjangan Lama', nominal: 50000, kena_pajak: true, kena_bpjs: true },
    ]);
  });

  it('simpanStrukturMassal mengirim satu panggilan POST dengan tunjangan berkode, baris tersembunyi, tarif_harian, pokok, dan bank', async () => {
    const f = pasang(() => ({ tersimpan: 1 }));
    const hasil = await simpanStrukturMassal([
      {
        userId: 'u1',
        pokok: 3500000,
        bank: 'BRI',
        rekening: '99',
        tunjangan: [
          { kode: 'kesehatan', nama: 'TJ Kesehatan', nominal: 300000, kenaPajak: true, kenaBpjs: false },
          { kode: 'kerajinan', nama: 'TJ Kerajinan', nominal: 100000, kenaPajak: true, kenaBpjs: true },
          { kode: 'makan', nama: 'Uang makan', nominal: 0, tarifHarian: 20000, kenaPajak: false, kenaBpjs: false },
          { nama: 'Jabatan Lama', nominal: 500000, kenaPajak: false, kenaBpjs: true },
        ],
      },
    ]);

    expect(hasil).toBe(1);
    const c = panggilan(f);
    expect(c.metode).toBe('POST');
    expect(c.url).toContain('/hris/payroll/struktur/massal');
    expect(c.body.baris).toHaveLength(1);
    expect(c.body.baris[0]).toEqual({
      user_id: 'u1',
      pokok: 3500000,
      bank_nama: 'BRI',
      bank_no: '99',
      tunjangan: [
        { kode: 'kesehatan', nama: 'TJ Kesehatan', nominal: 300000, kena_pajak: true, kena_bpjs: false },
        { kode: 'kerajinan', nama: 'TJ Kerajinan', nominal: 100000, kena_pajak: true, kena_bpjs: true },
        { kode: 'makan', nama: 'Uang makan', nominal: 0, tarif_harian: 20000, kena_pajak: false, kena_bpjs: false },
        { nama: 'Jabatan Lama', nominal: 500000, kena_pajak: false, kena_bpjs: true },
      ],
    });
  });

  it('simpanStrukturMassal melempar galat ketika server gagal menyimpan', async () => {
    pasang(() => new Response(JSON.stringify({ error: { code: 'validation_error', message: 'Semua atau tidak sama sekali' } }), { status: 422 }));
    await expect(simpanStrukturMassal([{ userId: 'u1', pokok: 1000000, bank: 'BCA', rekening: '123' }])).rejects.toThrow('Semua atau tidak sama sekali');
  });
});

describe('simulasiStruktur', () => {
  it('mengirim masukan simulasi dan memetakan keluaran termasuk tarif_harian null', async () => {
    const f = pasang(() => ({
      komponen: [
        { kode: 'pokok', nama: 'Gaji Pokok', nilai: 3000000 },
        { kode: 'kerajinan', nama: 'TJ Kerajinan', nilai: 100000 },
      ],
      tarif_harian: null,
      uang_makan: 0,
      potongan: {
        denda_telat: 0,
        denda_alpa: 0,
        bpjs_karyawan: { kesehatan: 30000, jht: 60000, jp: 30000, total: 120000 },
        pph_ter: 0,
        total: 120000,
      },
      total_potongan: 120000,
      thp: 2980000,
    }));

    const hasil = await simulasiStruktur({
      pokok: 3000000,
      hari_kerja: 26,
      hadir: 26,
      cuti: 0,
      ph: 0,
      izin_dibayar: 0,
      izin_tak_dibayar: 0,
      alpa: 0,
      tarif_harian: null,
    });

    const c = panggilan(f);
    expect(c.metode).toBe('POST');
    expect(c.url).toContain('/hris/payroll/struktur/simulasi');
    expect(c.body.tarif_harian).toBeNull();
    expect(hasil.tarif_harian).toBeNull();
    expect(hasil.thp).toBe(2980000);
    expect(hasil.komponen).toEqual([
      { kode: 'pokok', nama: 'Gaji Pokok', nilai: 3000000 },
      { kode: 'kerajinan', nama: 'TJ Kerajinan', nilai: 100000 },
    ]);
  });
});


describe('pergantian gaji di tengah bulan', () => {
  it('pengaturan memetakan pergantianGaji; server tanpa kunci itu dianggap tidak membagi bulan', async () => {
    pasang(() => ({ versi: 5, pergantianGaji: 'prorata' }));
    expect((await muatPengaturan()).pergantianGaji).toBe('prorata');
    pasang(() => ({ versi: 5, pergantianGaji: 'bulan_berikutnya' }));
    expect((await muatPengaturan()).pergantianGaji).toBe('bulan_berikutnya');
    pasang(() => ({ versi: 1 }));
    expect((await muatPengaturan()).pergantianGaji).toBe('bulan_berikutnya');
  });

  it('simpanPergantianGaji hanya mengirim pergantianGaji', async () => {
    const f = pasang(() => ({ versi: 6, pergantianGaji: 'bulan_berikutnya' }));
    const hasil = await simpanPergantianGaji('bulan_berikutnya');
    expect(panggilan(f)).toMatchObject({ metode: 'PUT', body: { pergantianGaji: 'bulan_berikutnya' } });
    expect(Object.keys(panggilan(f).body)).toEqual(['pergantianGaji']);
    expect(hasil.versi).toBe(6);
  });

  it('simpanPengaturan tidak ikut mengirim pergantianGaji dari pengaturan yang dimuat', async () => {
    const f = pasang(() => ({ versi: 7, pergantianGaji: 'prorata' }));
    const dimuat = await muatPengaturan();
    await simpanPengaturan(dimuat);
    expect(panggilan(f, 1).body).not.toHaveProperty('pergantianGaji');
  });

  it('perubahan gaji memuat berlaku_tanggal dan mengirimnya hanya bila ada', async () => {
    pasang(() => [
      { id: 'a', berlaku_bulan: '2026-10', berlaku_tanggal: '2026-10-22', pokok: 3240000, tunjangan: [], alasan: 'Training selesai', oleh: 'HR' },
      { id: 'b', berlaku_bulan: '2026-09', berlaku_tanggal: null, pokok: 2700000, tunjangan: [], alasan: '', oleh: 'HR' },
    ]);
    const daftar = await muatPerubahanGaji('u1');
    expect(daftar.map((p) => p.berlakuTanggal)).toEqual(['2026-10-22', null]);

    const f = pasang(() => ({}));
    await jadwalkanPerubahanGaji('u1', '2026-10', { pokok: 3240000, tunjangan: [] } as never, 'Training selesai', '2026-10-22');
    expect(panggilan(f).body).toMatchObject({ berlaku_bulan: '2026-10', berlaku_tanggal: '2026-10-22', pokok: 3240000 });
    await jadwalkanPerubahanGaji('u1', '2026-11', { pokok: 3300000, tunjangan: [] } as never, '');
    expect(panggilan(f, 1).body).not.toHaveProperty('berlaku_tanggal');
  });

  it('slip dan run membawa penanda pergantian gaji dan peringatannya', async () => {
    expect(petakanSlip({ user_id: 'u1', pokok: 1, pergantian_gaji: { tanggal: '2026-10-22' } } as never).pergantianGaji).toEqual({ tanggal: '2026-10-22' });
    expect(petakanSlip({ user_id: 'u1', pokok: 1 } as never).pergantianGaji).toBeUndefined();

    pasang(() => ({
      bulan: '2026-10',
      status: 'DRAF',
      baris: [
        { user_id: 'u1', nama: 'Satu', pergantian_gaji: { tanggal: '2026-10-22' } },
        { user_id: 'u2', nama: 'Dua', pergantian_gaji_tertahan: { tanggal: '2026-10-22', alasan: 'prorata_hari', pesan: 'Gaji berubah mulai 22 Oktober 2026, tetapi baris ini punya isian prorata hari.' } },
        { user_id: 'u3', nama: 'Tiga' },
      ],
      peringatan: { tanpa_struktur: [], pergantian_gaji: [{ user_id: 'u2', nama: 'Dua', tanggal: '2026-10-22', alasan: 'prorata_hari', pesan: 'Pesan dua' }] },
      total_thp: 0,
      draf_berubah: false,
      masukan: { baris: [], hari_raya: '' },
    }));
    const run = await bacaRun('2026-10');
    expect(run.baris[0]?.pergantianGaji).toEqual({ tanggal: '2026-10-22' });
    expect(run.baris[0]?.pergantianTertahan).toBeUndefined();
    expect(run.baris[1]?.pergantianGaji).toBeUndefined();
    expect(run.baris[1]?.pergantianTertahan).toMatchObject({ tanggal: '2026-10-22', alasan: 'prorata_hari' });
    expect(run.baris[2]?.pergantianGaji).toBeUndefined();
    expect(run.peringatan.pergantianGaji).toEqual([{ user_id: 'u2', nama: 'Dua', tanggal: '2026-10-22', alasan: 'prorata_hari', pesan: 'Pesan dua' }]);
  });

  it('run tanpa peringatan pergantian_gaji memberi daftar kosong', async () => {
    pasang(() => ({ bulan: '2026-10', status: 'DRAF', baris: [], total_thp: 0, masukan: { baris: [], hari_raya: '' } }));
    expect((await bacaRun('2026-10')).peringatan.pergantianGaji).toEqual([]);
  });
});
