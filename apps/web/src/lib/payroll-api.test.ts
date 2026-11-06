import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bacaRun,
  kirimKlaim,
  muatLaporan,
  muatPengaturan,
  muatSlip,
  petakanStruktur,
  putuskanLembur,
  riwayatLemburSaya,
  simpanPengaturan,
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
});

describe('struktur', () => {
  it('kategori TER mengikuti PTKP', () => {
    expect(petakanStruktur({ pokok: 1, tunjangan: [], ptkp: 'K/3' } as never).struktur.kategoriTer).toBe('C');
  });
});
