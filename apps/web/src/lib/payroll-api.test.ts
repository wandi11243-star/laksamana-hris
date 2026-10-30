import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@laksamana/api';
import { klien } from './api';
import { payrollApi } from './payroll-api';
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
