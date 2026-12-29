import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UpahHarian } from './UpahHarian';
import { PenyediaAuth } from '../../lib/auth';
import * as upahHarianApi from '../../lib/upah-harian-api';
import type { UpahHarianData } from '../../lib/upah-harian-api';

const dummyData: UpahHarianData = {
  senin: '2026-11-09',
  sampai: '2026-11-15',
  boleh_tandai: true,
  jam_dasar: 6,
  tambahan_panjang: 20000,
  tarif_kosong: ['Barista'],
  ringkasan: {
    orang: 5,
    transfer: 4,
    shift: 12,
    total: 1460000,
    sudah_transfer: 1,
    sisa: 1100000,
    alfa: 2,
    belum_dikonfirmasi: 3,
  },
  tujuan: [
    {
      kunci: 'BANK|1234567890',
      jenis: 'BANK',
      bank: 'BCA',
      nomor: '1234 5678 90',
      atas_nama: 'Budi',
      lengkap: true,
      total: 360000,
      shift: 3,
      lunas: null,
      orang: [
        {
          dw_id: 'dw1',
          nama: 'Budi',
          shift: 3,
          jam: 21.0,
          total: 360000,
          alfa: 0,
          belum: 1,
          rincian: [
            {
              id: 'a1',
              tgl: '2026-11-09',
              m: '17:00',
              s: '01:00',
              divisi: 'FNB',
              posisi: 'Waiter/Waitress',
              jam: 8.0,
              tarif: 100000,
              tambahan: 20000,
              upah: 120000,
              hadir: 'HADIR',
              dibayar: true,
            },
          ],
        },
      ],
    },
    {
      kunci: 'GOPAY|08123456789',
      jenis: 'GOPAY',
      bank: '',
      nomor: '08123456789',
      atas_nama: 'Siti',
      lengkap: true,
      total: 200000,
      shift: 2,
      lunas: { at: 1762750000000, oleh: 'Rina HR' },
      orang: [
        {
          dw_id: 'dw2',
          nama: 'Siti',
          shift: 2,
          jam: 14.0,
          total: 200000,
          alfa: 0,
          belum: 0,
          rincian: [
            {
              id: 'a2',
              tgl: '2026-11-10',
              m: '10:00',
              s: '17:00',
              divisi: 'Kitchen',
              posisi: 'Cook Helper',
              jam: 7.0,
              tarif: 100000,
              tambahan: 0,
              upah: 100000,
              hadir: 'HADIR',
              dibayar: true,
            },
          ],
        },
      ],
    },
    {
      kunci: 'KOSONG|dw3',
      jenis: 'BANK',
      bank: '',
      nomor: '',
      atas_nama: 'Andi',
      lengkap: false,
      total: 0,
      shift: 1,
      lunas: null,
      orang: [
        {
          dw_id: 'dw3',
          nama: 'Andi',
          shift: 1,
          jam: 6.0,
          total: 0,
          alfa: 1,
          belum: 0,
          rincian: [
            {
              id: 'a3',
              tgl: '2026-11-11',
              m: '09:00',
              s: '15:00',
              divisi: 'FNB',
              posisi: 'Barista',
              jam: 6.0,
              tarif: 0,
              tambahan: 0,
              upah: 0,
              hadir: 'ALFA',
              dibayar: false,
            },
          ],
        },
      ],
    },
    {
      kunci: 'KOSONG|dw4',
      jenis: 'BANK',
      bank: '',
      nomor: '',
      atas_nama: 'Doni',
      lengkap: false,
      total: 0,
      shift: 1,
      lunas: null,
      orang: [
        {
          dw_id: 'dw4',
          nama: 'Doni',
          shift: 1,
          jam: 6.0,
          total: 0,
          alfa: 0,
          belum: 1,
          rincian: [
            {
              id: 'a4',
              tgl: '2026-11-12',
              m: '09:00',
              s: '15:00',
              divisi: 'FNB',
              posisi: 'Barista',
              jam: 6.0,
              tarif: 0,
              tambahan: 0,
              upah: 0,
              hadir: '',
              dibayar: true,
            },
          ],
        },
      ],
    },
  ],
};

// The server filters, orders and cuts the destinations.
function palsukan(sumber: () => UpahHarianData) {
  return vi.spyOn(upahHarianApi, 'bacaUpahHarianHalaman').mockImplementation(async (_senin, { jenis, halaman, per }) => {
    const data = sumber();
    const perJenis: Record<string, number> = {};
    for (const t of data.tujuan) perJenis[t.jenis.toUpperCase()] = (perJenis[t.jenis.toUpperCase()] ?? 0) + 1;
    const cocok = data.tujuan.filter((t) => jenis === '' || t.jenis.toUpperCase() === jenis);
    const urut = [...cocok.filter((t) => t.total > 0), ...cocok.filter((t) => t.total === 0)];
    return { data: { ...data, tujuan: urut.slice((halaman - 1) * per, halaman * per) }, meta: { total: cocok.length, semua: data.tujuan.length, per_jenis: perJenis } };
  });
}

function tampil(dataMock: UpahHarianData = dummyData, path = '/kelola/payroll/upah-harian?senin=2026-11-09') {
  palsukan(() => dataMock);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <UpahHarian />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('UpahHarian page', () => {
  beforeEach(() => {
    localStorage.setItem('hris_token', 'tes');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders summary + notices', async () => {
    tampil();

    // Summary cards
    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();
    expect(screen.getByText('Rp1.100.000')).toBeTruthy();
    expect(screen.getByText('1 / 4')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();

    // Notices
    expect(screen.getByText(/2 shift tidak dibayar karena ditandai tidak hadir/)).toBeTruthy();
    expect(
      screen.getByText(
        /3 shift belum dikonfirmasi kehadirannya dan tetap dihitung\. Periksa di Panel DW > Konfirmasi Kehadiran\./,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(/Tarif belum disetel untuk: Barista\. Upahnya terhitung Rp0\. Atur di Panel DW > Pengaturan\./),
    ).toBeTruthy();
  });

  it('expand shows shifts', async () => {
    tampil();

    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();

    // Find expand button for Budi
    const expandBtn = screen.getAllByRole('button', { name: /Rincian shift Budi/i })[0];
    expect(expandBtn).toBeDefined();
    fireEvent.click(expandBtn!);

    // Shifts should now be visible
    expect(screen.getAllByText('Sen, 9 Nov').length).toBeGreaterThan(0);
    expect(screen.getAllByText('17:00–01:00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Waiter/Waitress').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hadir').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rp120.000').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\+ Rp20\.000 shift panjang/).length).toBeGreaterThan(0);
  });

  it('Setujui sends the shift id and refetches; DW cannot see it before', async () => {
    const belum = structuredClone(dummyData);
    belum.tujuan[0]!.orang[0]!.rincian[0] = { ...belum.tujuan[0]!.orang[0]!.rincian[0]!, upah_setuju: null, upah_terlihat: false };
    const setujuiSpy = vi.spyOn(upahHarianApi, 'setujuiUpahHarian').mockResolvedValueOnce({ nyala: true, setuju: { a1: { at: 1, oleh: 'HRD' } } });
    tampil(belum);
    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Rincian shift Budi/i })[0]!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Setujui' })[0]!);
    await waitFor(() => expect(setujuiSpy).toHaveBeenCalledWith('2026-11-09', ['a1'], true));
    await waitFor(() => expect(upahHarianApi.bacaUpahHarianHalaman).toHaveBeenCalledTimes(2));
  });

  it('approved shift shows Disetujui with Batalkan', async () => {
    const sudah = structuredClone(dummyData);
    sudah.tujuan[0]!.orang[0]!.rincian[0] = { ...sudah.tujuan[0]!.orang[0]!.rincian[0]!, upah_setuju: { at: 1, oleh: 'HRD' }, upah_terlihat: true };
    const setujuiSpy = vi.spyOn(upahHarianApi, 'setujuiUpahHarian').mockResolvedValueOnce({ nyala: false, setuju: { a1: null } });
    tampil(sudah);
    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: /Rincian shift Budi/i })[0]!);
    expect(screen.getAllByText('Disetujui').length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Batalkan' })[0]!);
    await waitFor(() => expect(setujuiSpy).toHaveBeenCalledWith('2026-11-09', ['a1'], false));
  });

  it('tick calls tandaiUpahHarian with the right args', async () => {
    const tandaiSpy = vi.spyOn(upahHarianApi, 'tandaiUpahHarian').mockResolvedValueOnce({
      kunci: 'BANK|1234567890',
      nyala: true,
      lunas: { at: Date.now(), oleh: 'HR' },
    });

    tampil();

    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();

    const tombolTandai = screen.getAllByRole('button', { name: 'Tandai sudah ditransfer' })[0];
    expect(tombolTandai).toBeDefined();
    fireEvent.click(tombolTandai!);

    await waitFor(() => {
      expect(tandaiSpy).toHaveBeenCalledWith('2026-11-09', 'BANK|1234567890', true);
    });
  });

  it('un-tick asks for confirmation first', async () => {
    const tandaiSpy = vi.spyOn(upahHarianApi, 'tandaiUpahHarian').mockResolvedValueOnce({
      kunci: 'GOPAY|08123456789',
      nyala: false,
      lunas: null,
    });

    tampil();

    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();

    // Click "Sudah ditransfer" on Siti's row
    const tombolSudah = screen.getAllByRole('button', { name: /Sudah ditransfer/ })[0];
    expect(tombolSudah).toBeDefined();
    fireEvent.click(tombolSudah!);

    // Confirmation dialog appears
    expect(await screen.findByRole('dialog', { name: /Konfirmasi pembatalan transfer/i })).toBeTruthy();
    expect(screen.getByText('Batalkan tanda transfer?')).toBeTruthy();
    expect(
      screen.getByText(
        /Tanda transfer Rp200\.000 ke GoPay 08123456789 a\.n\. Siti akan dibatalkan\. Tanda ini juga hilang dari halaman Pembayaran di Panel DW\./,
      ),
    ).toBeTruthy();
    expect(tandaiSpy).not.toHaveBeenCalled();

    // Confirm cancellation
    const tombolKonfirmasi = screen.getByRole('button', { name: 'Ya, batalkan' });
    fireEvent.click(tombolKonfirmasi);

    await waitFor(() => {
      expect(tandaiSpy).toHaveBeenCalledWith('2026-11-09', 'GOPAY|08123456789', false);
    });
  });

  it('read-only user sees no tick button', async () => {
    const readOnlyData: UpahHarianData = {
      ...dummyData,
      boleh_tandai: false,
    };

    tampil(readOnlyData);

    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();

    expect(screen.queryByRole('button', { name: 'Tandai sudah ditransfer' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Sudah ditransfer/ })).toBeNull();

    // Instead, disabled badges with explanatory title
    const badges = screen.getAllByTitle('Hanya HRD Panel DW yang bisa menandai transfer.');
    expect(badges.length).toBeGreaterThan(0);
  });

  it('shows "Tidak hadir" for all-ALFA zero-total destination and "Tarif belum disetel" for missing tariff', async () => {
    tampil();

    expect(await screen.findByText('Rp1.460.000')).toBeTruthy();

    // Verify filter count reflects all 4 destinations
    expect(screen.getByText('Semua (4)')).toBeTruthy();

    // Andi's destination (all ALFA) shows "Tidak hadir"
    const tidakHadir = screen.getAllByText('Tidak hadir');
    expect(tidakHadir.length).toBeGreaterThan(0);

    // Doni's destination (paid shift with missing tariff) shows "Tarif belum disetel"
    const tarifBelumDisetel = screen.getAllByText('Tarif belum disetel');
    expect(tarifBelumDisetel.length).toBeGreaterThan(0);
  });
});
