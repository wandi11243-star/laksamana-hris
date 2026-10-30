import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type components } from '@laksamana/api';
import { klien } from './api';
import {
  idDariServer,
  kirimKlaimServer,
  kirimLemburServer,
  kunciRunServer,
  muatLaporanServer,
  muatSlipServer,
  muatStrukturServer,
  petakanKlaim,
  petakanLaporan,
  petakanLembur,
  petakanSlip,
  petakanStruktur,
  putuskanLemburServer,
  rapelRunServer,
  setujuRunServer,
  simpanStrukturServer,
  susunRunServer,
  payrollApi,
} from './payroll-api';
import { getPengaturan, simpanPengaturan } from './payroll-store/pengaturan';
import type { AntreanItem, Rapel } from './payroll-store/tipe';

vi.mock('./api', () => ({
  klien: { get: vi.fn(), post: vi.fn(), del: vi.fn(), put: vi.fn() },
}));

const ambilKlien = () => vi.mocked(klien);

beforeEach(() => {
  localStorage.removeItem('hris_payroll_v1');
  localStorage.removeItem('hris_payroll_pengaturan_v1');
  localStorage.removeItem('hris_nama');
  vi.clearAllMocks();
});

describe('payrollApi GET query', () => {
  it('filter antrean dan rapel via query string, bukan body', async () => {
    await payrollApi.post<AntreanItem>('/antrean', { bulan: '2026-11', jenis: 'persetujuan-lembur' });
    await payrollApi.post<AntreanItem>('/antrean', { bulan: '2026-12', jenis: 'persetujuan-lembur' });
    const antreNov = await payrollApi.get<AntreanItem[]>('/antrean?bulan=2026-11');
    expect(antreNov).toHaveLength(1);
    expect(antreNov[0]!.bulan).toBe('2026-11');
    expect(await payrollApi.get<AntreanItem[]>('/antrean')).toHaveLength(2);

    await payrollApi.post<Rapel>('/rapel', { bulanBerikut: '2026-12', selisih: 150000 });
    const total = await payrollApi.get<number>('/rapel?bulan=2026-12');
    expect(total).toBe(150000);
    expect(await payrollApi.get<Rapel[]>('/rapel')).toHaveLength(1);
  });
});

describe('payrollApi mode server', () => {
  function keServer(): void {
    simpanPengaturan({ ...getPengaturan(), sumberData: 'server' });
  }

  it('lokal tetap: tanpa sumberData, router lokal dipakai dan klien tak dipanggil', async () => {
    await payrollApi.post<AntreanItem>('/antrean', { bulan: '2026-12', jenis: 'persetujuan-lembur' });
    expect(await payrollApi.get<AntreanItem[]>('/antrean')).toHaveLength(1);
    expect(ambilKlien().get).not.toHaveBeenCalled();
    expect(ambilKlien().post).not.toHaveBeenCalled();
  });

  it('server memetakan struktur ke URL backend dan mengembalikan data', async () => {
    keServer();
    ambilKlien().get.mockResolvedValue({ gajiPokok: 3000000 });
    const hasil = await payrollApi.get<{ gajiPokok: number }>('/struktur/u1');
    expect(ambilKlien().get).toHaveBeenCalledWith('/hris/payroll/struktur?user_id=u1');
    expect(hasil).toEqual({ gajiPokok: 3000000 });
  });

  it('server meneruskan 403 sebagai pesan Indonesia', async () => {
    keServer();
    ambilKlien().get.mockRejectedValue(new ApiError(403, { code: 'forbidden', message: 'Tidak berhak.' }));
    const galat = await payrollApi.get('/struktur/u1').catch((e: unknown) => e);
    expect(galat).toBeInstanceOf(ApiError);
    expect((galat as ApiError).status).toBe(403);
    expect((galat as Error).message).toMatch(/hak|berhak|akses/i);
  });
});

type Skema = components['schemas'];

const LEMBUR_SERVER: Skema['HrisLembur'] = {
  id: 'lb-1',
  user_id: 'u-kru',
  nama: 'Kru',
  tanggal: '2026-10-20',
  mulai: '18:00',
  selesai: '20:00',
  jam: 2,
  tarif_per_jam: 10000,
  nominal: 20000,
  alasan: 'bantu event malam',
  pra_setuju: true,
  status: 'MENUNGGU_HR',
  bulan_run: '2026-10',
  disetujui_kepala_oleh: 'kepala',
  disetujui_hr_oleh: '',
  diajukan_at: 1760918400000,
  berubah: 1,
};

const KLAIM_SERVER: Skema['HrisKlaim'] = {
  id: 'kl-1',
  user_id: 'u-kru',
  nama: 'Kru',
  tanggal: '2026-10-19',
  kategori: 'parkir',
  nominal: 50000,
  struk_nama: 'struk-1.jpg',
  status: 'MENUNGGU',
  bulan_run: '2026-10',
  plafon: 200000,
  diajukan_at: 1760918400000,
  berubah: 1,
};

const STRUKTUR_SERVER: Skema['HrisGajiStruktur'] = {
  user_id: 'u9',
  pokok: 3000000,
  tunjangan: [
    { nama: 'Jabatan', nominal: 500000, kena_pajak: true, kena_bpjs: true },
    { nama: 'Transport', nominal: 200000, kena_pajak: true, kena_bpjs: false },
    { nama: 'Makan', nominal: 100000, kena_pajak: false, kena_bpjs: false },
    { nama: 'Kehadiran', nominal: 200000, kena_pajak: true, kena_bpjs: true },
  ] as unknown as Skema['HrisGajiStruktur']['tunjangan'],
  bank_nama: 'BCA',
  bank_no: '1234567890',
  npwp: '',
  ptkp: 'TK/0',
  probation: false,
};

const SLIP_SERVER: Skema['HrisPayrollSlip'] = {
  bulan: '2026-10',
  user_id: 'u-kru',
  nama: 'Kru',
  bank_nama: 'BCA',
  bank_no: '1234567890',
  pokok: 3000000,
  tunjangan_jabatan: 500000,
  transport_makan: 300000,
  tunjangan_kehadiran: 200000,
  lembur_jam: 4,
  lembur: 40000,
  thr: 0,
  rapel: 0,
  tunjangan_pajak: 0,
  klaim: 50000,
  bruto_pajak: 4090000,
  upah_bpjs: 3500000,
  pph_ter: 0,
  bpjs_karyawan: { jht: 70000, total: 70000 } as unknown as Skema['HrisPayrollSlip']['bpjs_karyawan'],
  bpjs_perusahaan: { total: 140000 } as unknown as Skema['HrisPayrollSlip']['bpjs_perusahaan'],
  denda_telat: 0,
  denda_alpa: 0,
  thp: 4020000,
  hadir: 26,
  hari_kerja: 26,
  masa_kerja_bulan: 12,
  versi_pengaturan: 3,
};

const RUN_SERVER: Skema['HrisPayrollRun'] = {
  bulan: '2026-10',
  status: 'TERKUNCI',
  sidik_draf: 'sidik-abc',
  disetujui_finance: true,
  disetujui_finance_oleh: 'Finance',
  kunci_oleh: 'Pemilik',
};

const LAPORAN_SERVER: Skema['HrisPayrollLaporan'] = {
  bulan: '2026-10',
  divisi: null,
  baris: [{ user_id: 'u-kru', nama: 'Kru', divisi: 'Dapur', total: 4160000 }] as unknown as Skema['HrisPayrollLaporan']['baris'],
  jumlah_orang: 1,
  total: 4160000,
};

describe('payrollApi server: galat 409/422 diteruskan', () => {
  function keServer(): void {
    simpanPengaturan({ ...getPengaturan(), sumberData: 'server' });
  }

  it('putusan lembur ganda: 409 already_decided teruskan kode', async () => {
    keServer();
    ambilKlien().post.mockRejectedValue(new ApiError(409, { code: 'already_decided', message: 'Sudah diputus.' }));
    const galat = await putuskanLemburServer('lb-1', true, 'hr').catch((e: unknown) => e);
    expect(ambilKlien().post).toHaveBeenCalledWith('/hris/lembur/lb-1/hr', { status: 'DISETUJUI' });
    expect(galat).toBeInstanceOf(ApiError);
    expect((galat as ApiError).status).toBe(409);
    expect((galat as ApiError).code).toBe('already_decided');
    expect((galat as Error).message).toMatch(/putus|diputus|sudah/i);
  });

  it('klaim lewat plafon: 422 plafon_terlampaui teruskan kode + pesan Indonesia', async () => {
    keServer();
    ambilKlien().post.mockRejectedValue(
      new ApiError(422, { code: 'plafon_terlampaui', message: 'Melebihi plafon parkir.' }),
    );
    const galat = await kirimKlaimServer({
      tanggal: '2026-10-19',
      kategori: 'parkir',
      nominal: 500000,
      struk_nama: 'struk-1.jpg',
    }).catch((e: unknown) => e);
    expect(galat).toBeInstanceOf(ApiError);
    expect((galat as ApiError).status).toBe(422);
    expect((galat as ApiError).code).toBe('plafon_terlampaui');
    expect((galat as Error).message).toMatch(/plafon/i);
  });

  it('kunci tanpa setuju: 422 belum_disetujui teruskan kode', async () => {
    keServer();
    ambilKlien().post.mockRejectedValue(new ApiError(422, { code: 'belum_disetujui', message: 'Belum disetujui Finance.' }));
    const galat = await kunciRunServer('2026-10').catch((e: unknown) => e);
    expect(ambilKlien().post).toHaveBeenCalledWith('/hris/payroll/run/2026-10/kunci', {});
    expect((galat as ApiError).status).toBe(422);
    expect((galat as ApiError).code).toBe('belum_disetujui');
  });

  it('rapel ke bulan terkunci: 409 run_terkunci teruskan kode', async () => {
    keServer();
    ambilKlien().post.mockRejectedValue(new ApiError(409, { code: 'run_terkunci', message: 'Run terkunci.' }));
    const galat = await rapelRunServer('2026-10', { user_id: 'u-kru', selisih: 50000 }).catch((e: unknown) => e);
    expect((galat as ApiError).status).toBe(409);
    expect((galat as ApiError).code).toBe('run_terkunci');
  });
});

describe('payrollApi server: petakan snake_case → tipe lokal', () => {
  function keServer(): void {
    simpanPengaturan({ ...getPengaturan(), sumberData: 'server' });
  }

  it('map lembur MENUNGGU_HR → menunggu-hr + bulan_run', () => {
    const item = petakanLembur(LEMBUR_SERVER);
    expect(item.id).toBe('lb-1');
    expect(item.status).toBe('menunggu-hr');
    expect(item.bulan).toBe('2026-10');
    expect(item.jam).toBe(2);
    expect(item.oleh).toBe('Kru');
  });

  it('kirim lembur POST snake_case lalu map respons', async () => {
    keServer();
    ambilKlien().post.mockResolvedValue({ ...LEMBUR_SERVER, status: 'MENUNGGU' });
    const item = await kirimLemburServer({
      tanggal: '2026-10-20',
      mulai: '18:00',
      selesai: '20:00',
      alasan: 'bantu event malam',
      pra_setuju: true,
    });
    expect(ambilKlien().post).toHaveBeenCalledWith('/hris/lembur', {
      tanggal: '2026-10-20',
      mulai: '18:00',
      selesai: '20:00',
      alasan: 'bantu event malam',
      pra_setuju: true,
    });
    expect(item.status).toBe('menunggu-kepala');
  });

  it('map klaim kategori + struk_nama → tipe lokal', () => {
    const item = petakanKlaim(KLAIM_SERVER);
    expect(item.status).toBe('menunggu-kepala');
    expect(item.kategori).toBe('parkir');
    expect(item.strukNama).toBe('struk-1.jpg');
    expect(item.bulan).toBe('2026-10');
  });

  it('kirim klaim POST struk_nama lalu map respons', async () => {
    keServer();
    ambilKlien().post.mockResolvedValue(KLAIM_SERVER);
    const item = await kirimKlaimServer({
      tanggal: '2026-10-19',
      kategori: 'parkir',
      nominal: 50000,
      struk_nama: 'struk-1.jpg',
    });
    expect(ambilKlien().post).toHaveBeenCalledWith('/hris/klaim', {
      tanggal: '2026-10-19',
      kategori: 'parkir',
      nominal: 50000,
      struk_nama: 'struk-1.jpg',
    });
    expect(item.nominal).toBe(50000);
  });

  it('map struktur snake→lokal: pokok, tunjangan[], bank_nama/no, ptkp', () => {
    const { struktur, bank, rekening, ptkp, probation } = petakanStruktur(STRUKTUR_SERVER);
    expect(struktur.pokok).toBe(3000000);
    expect(struktur.tunjanganJabatan.nilai).toBe(500000);
    expect(struktur.tunjanganTransport.nilai).toBe(200000);
    expect(struktur.tunjanganMakan.nilai).toBe(100000);
    expect(struktur.tunjanganKehadiran.nilai).toBe(200000);
    expect(struktur.tunjanganTransport.kenaBpjs).toBe(false);
    expect(bank).toBe('BCA');
    expect(rekening).toBe('1234567890');
    expect(ptkp).toBe('TK/0');
    expect(probation).toBe(false);
  });

  it('muat struktur server GET ?user_id= lalu map', async () => {
    keServer();
    ambilKlien().get.mockResolvedValue(STRUKTUR_SERVER);
    const hasil = await muatStrukturServer('u9');
    expect(ambilKlien().get).toHaveBeenCalledWith('/hris/payroll/struktur?user_id=u9');
    expect(hasil.struktur.pokok).toBe(3000000);
    expect(hasil.bank).toBe('BCA');
  });

  it('simpan struktur server PUT tunjangan[] + bank', async () => {
    keServer();
    ambilKlien().put.mockResolvedValue(STRUKTUR_SERVER);
    const { struktur } = petakanStruktur(STRUKTUR_SERVER);
    const hasil = await simpanStrukturServer('u9', struktur, {
      bank: 'BCA',
      rekening: '1234567890',
      npwp: '',
      ptkp: 'TK/0',
      probation: false,
    });
    expect(ambilKlien().put).toHaveBeenCalledWith(
      '/hris/payroll/struktur/u9',
      expect.objectContaining({ pokok: 3000000, bank_nama: 'BCA', bank_no: '1234567890' }),
    );
    expect(hasil.struktur.pokok).toBe(3000000);
  });

  it('map slip frozen: thp + komponen + bpjs', () => {
    const baris = petakanSlip(SLIP_SERVER);
    expect(baris.kru).toBe('u-kru');
    expect(baris.slip.thp).toBe(4020000);
    expect(baris.slip.pokok).toBe(3000000);
    expect(baris.slip.klaim).toBe(50000);
    expect(baris.slip.lembur).toBe(40000);
    expect(baris.slip.bpjsPerusahaan.total).toBe(140000);
    expect(baris.bank).toBe('BCA');
    expect(baris.rekening).toBe('1234567890');
  });

  it('muat slip server GET /slip?bulan= lalu map', async () => {
    keServer();
    ambilKlien().get.mockResolvedValue(SLIP_SERVER);
    const baris = await muatSlipServer('2026-10');
    expect(ambilKlien().get).toHaveBeenCalledWith('/hris/slip?bulan=2026-10');
    expect(baris?.slip.thp).toBe(4020000);
  });

  it('susun run server POST lalu pakai baris snapshot (tanpa hitung ulang)', async () => {
    keServer();
    ambilKlien().post.mockResolvedValue({
      ...RUN_SERVER,
      status: 'DRAF',
      baris: [SLIP_SERVER],
      total_thp: 4020000,
      jumlah_baris: 1,
      hadir_otomatis: false,
    });
    const draf = await susunRunServer('2026-10');
    expect(ambilKlien().post).toHaveBeenCalledWith('/hris/payroll/run/2026-10/susun', {});
    expect(draf.status).toBe('DRAF');
    expect(draf.baris).toHaveLength(1);
    expect(draf.baris[0]!.slip.thp).toBe(4020000);
    expect(draf.total_thp).toBe(4020000);
  });

  it('setuju run mengikat sidik_draf server', async () => {
    keServer();
    ambilKlien().post.mockResolvedValue({ ...RUN_SERVER, status: 'REVIEW' });
    const run = await setujuRunServer('2026-10');
    expect(ambilKlien().post).toHaveBeenCalledWith('/hris/payroll/run/2026-10/setuju', {});
    expect(run.status).toBe('REVIEW');
    expect(run.sidik_draf).toBe('sidik-abc');
    expect(run.disetujui_finance).toBe(true);
  });

  it('map laporan: total biaya + baris per orang', () => {
    const laporan = petakanLaporan(LAPORAN_SERVER);
    expect(laporan.total).toBe(4160000);
    expect(laporan.jumlah_orang).toBe(1);
    expect(laporan.baris[0]).toEqual({ user_id: 'u-kru', nama: 'Kru', divisi: 'Dapur', total: 4160000 });
  });

  it('muat laporan server GET ?bulan= lalu map', async () => {
    keServer();
    ambilKlien().get.mockResolvedValue(LAPORAN_SERVER);
    const laporan = await muatLaporanServer('2026-10');
    expect(ambilKlien().get).toHaveBeenCalledWith('/hris/payroll/laporan?bulan=2026-10');
    expect(laporan.total).toBe(4160000);
  });
});

describe('payrollApi server: id sesi + normalisasi', () => {
  function keServer(): void {
    simpanPengaturan({ ...getPengaturan(), sumberData: 'server' });
  }

  it('id respons server terdaftar; id lokal tidak', async () => {
    keServer();
    ambilKlien().post.mockResolvedValue({ ...LEMBUR_SERVER, id: 'lb-sesi-9' });
    const item = await kirimLemburServer({
      tanggal: '2026-10-20',
      mulai: '18:00',
      selesai: '20:00',
      alasan: 'bantu event malam',
      pra_setuju: true,
    });
    expect(idDariServer(item.id)).toBe(true);
    expect(idDariServer('id-lokal-xyz')).toBe(false);
  });

  it('diajukan_at detik ternormalisasi ke mili', () => {
    const item = petakanLembur({ ...LEMBUR_SERVER, diajukan_at: 1760918400 });
    expect(item.dibuat).toBe(new Date(1760918400000).toISOString());
  });

  it('kategoriTer eksplisit A (backend tak kirim kategori)', () => {
    expect(petakanStruktur(STRUKTUR_SERVER).struktur.kategoriTer).toBe('A');
  });
});
