import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { JenisIzin } from '@laksamana/api';
import { JenisIzinKelola } from './JenisIzinKelola';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';

vi.mock('../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
    sesiMati: () => false,
  };
});

const SAKIT: JenisIzin = {
  id: 'j-sakit',
  nama: 'Sakit',
  dibayar: true,
  batas_dibayar_hari: 3,
  tanpa_kepala: true,
  bukti_rahasia: true,
  bukti_galeri: true,
  mundur_koreksi: true,
  wajib_bukti: true,
  aktif: true,
  urutan: 1,
  berubah: 2,
};

const PRIBADI: JenisIzin = {
  id: 'j-pribadi',
  nama: 'Urusan pribadi',
  dibayar: false,
  batas_dibayar_hari: null,
  tanpa_kepala: false,
  bukti_rahasia: false,
  bukti_galeri: false,
  mundur_koreksi: false,
  wajib_bukti: false,
  aktif: false,
  urutan: 2,
  berubah: 1,
};

function pasang(daftar: JenisIzin[] = [SAKIT, PRIBADI], koreksiMaksHari = 7) {
  (klien.get as Mock).mockImplementation(async (url: string) => {
    if (url === '/hris/izin-jenis?semua=1') return daftar;
    if (url === '/hris/me/today') return { siapa: { id: 'hr1', nama: 'HR' }, lingkup: 'semua', aturan: { koreksiMaksHari } };
    throw new Error(`unexpected ${url}`);
  });
  (klien.put as Mock).mockResolvedValue({});
  (klien.post as Mock).mockResolvedValue({});
}

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <PenyediaAuth>
        <JenisIzinKelola />
      </PenyediaAuth>
    </QueryClientProvider>,
  );
}

describe('JenisIzinKelola', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it('menampilkan ringkasan aturan ringkas di setiap baris jenis izin', async () => {
    pasang();
    tampil();
    expect(await screen.findByText('Sakit')).toBeTruthy();
    expect(
      screen.getByText('Dibayar s.d. 3 hari/bulan · Langsung ke HR · Bukti rahasia · Bukti dari galeri · Boleh tanggal lewat · Wajib bukti'),
    ).toBeTruthy();
    expect(screen.getByText('Urusan pribadi')).toBeTruthy();
    expect(screen.getByText('Tidak dibayar · Nonaktif')).toBeTruthy();
  });

  it('mengirim body PUT yang tepat untuk pilihan Dibayar penuh, Dibayar sampai N hari, dan Tidak dibayar beserta semua flag', async () => {
    pasang([SAKIT]);
    tampil();
    const baris = (await screen.findByText('Sakit')).closest('li') as HTMLElement;

    // 1) Switch to Dibayar penuh and flip flags
    fireEvent.click(within(baris).getByRole('button', { name: 'Ubah' }));
    expect(within(baris).getByText(/7 hari ke belakang/)).toBeTruthy();

    fireEvent.click(within(baris).getByRole('radio', { name: 'Dibayar penuh' }));
    fireEvent.click(within(baris).getByRole('checkbox', { name: 'Langsung ke HR (tanpa Kepala Divisi)' }));
    fireEvent.click(within(baris).getByRole('checkbox', { name: 'Bukti hanya untuk HR dan pemohon' }));
    fireEvent.click(within(baris).getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(klien.put).toHaveBeenCalledTimes(1));
    expect((klien.put as Mock).mock.calls[0]).toEqual([
      '/hris/izin-jenis/j-sakit',
      {
        nama: 'Sakit',
        dibayar: true,
        batas_dibayar_hari: null,
        tanpa_kepala: false,
        bukti_rahasia: false,
        bukti_galeri: true,
        mundur_koreksi: true,
        wajib_bukti: true,
        aktif: true,
      },
    ]);

    // 2) Switch to Dibayar sampai 5 hari per bulan
    fireEvent.click(within(baris).getByRole('button', { name: 'Ubah' }));
    fireEvent.click(within(baris).getByRole('radio', { name: /Dibayar sampai/ }));
    fireEvent.change(within(baris).getByLabelText(/Batas hari dibayar per bulan/), { target: { value: '5' } });
    fireEvent.click(within(baris).getByRole('checkbox', { name: 'Bukti boleh dari galeri' }));
    fireEvent.click(within(baris).getByRole('checkbox', { name: 'Boleh diajukan untuk tanggal lewat' }));
    fireEvent.click(within(baris).getByRole('checkbox', { name: 'Aktif' }));
    fireEvent.click(within(baris).getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(klien.put).toHaveBeenCalledTimes(2));
    expect((klien.put as Mock).mock.calls[1]).toEqual([
      '/hris/izin-jenis/j-sakit',
      {
        nama: 'Sakit',
        dibayar: true,
        batas_dibayar_hari: 5,
        tanpa_kepala: true,
        bukti_rahasia: true,
        bukti_galeri: false,
        mundur_koreksi: false,
        wajib_bukti: true,
        aktif: false,
      },
    ]);

    // 3) Switch to Tidak dibayar
    fireEvent.click(within(baris).getByRole('button', { name: 'Ubah' }));
    fireEvent.click(within(baris).getByRole('radio', { name: 'Tidak dibayar' }));
    fireEvent.click(within(baris).getByRole('checkbox', { name: 'Wajib bukti' }));
    fireEvent.click(within(baris).getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(klien.put).toHaveBeenCalledTimes(3));
    expect((klien.put as Mock).mock.calls[2]).toEqual([
      '/hris/izin-jenis/j-sakit',
      {
        nama: 'Sakit',
        dibayar: false,
        batas_dibayar_hari: null,
        tanpa_kepala: true,
        bukti_rahasia: true,
        bukti_galeri: true,
        mundur_koreksi: true,
        wajib_bukti: false,
        aktif: true,
      },
    ]);
  });

  it('menambah jenis izin baru mengirim POST dengan batas hari dan flag yang dipilih', async () => {
    pasang([SAKIT], 10);
    tampil();
    await screen.findByText('Sakit');
    const tambah = screen.getByRole('region', { name: 'Tambah jenis izin baru' });

    expect(within(tambah).getByText(/10 hari ke belakang/)).toBeTruthy();
    fireEvent.change(within(tambah).getByLabelText('Jenis izin baru'), { target: { value: 'Duka' } });
    fireEvent.click(within(tambah).getByRole('radio', { name: /Dibayar sampai/ }));
    const batasInput = within(tambah).getByLabelText(/Batas hari dibayar per bulan/);

    // Invalid 0 disables submit and shows alert
    fireEvent.change(batasInput, { target: { value: '0' } });
    expect(within(tambah).getByRole('alert').textContent).toContain('minimal 1');
    expect((within(tambah).getByRole('button', { name: 'Tambah' }) as HTMLButtonElement).disabled).toBe(true);

    // Valid value 2 + flags
    fireEvent.change(batasInput, { target: { value: '2' } });
    fireEvent.click(within(tambah).getByRole('checkbox', { name: 'Langsung ke HR (tanpa Kepala Divisi)' }));
    fireEvent.click(within(tambah).getByRole('checkbox', { name: 'Bukti hanya untuk HR dan pemohon' }));
    fireEvent.click(within(tambah).getByRole('checkbox', { name: 'Bukti boleh dari galeri' }));
    fireEvent.click(within(tambah).getByRole('checkbox', { name: 'Boleh diajukan untuk tanggal lewat' }));
    fireEvent.click(within(tambah).getByRole('button', { name: 'Tambah' }));

    await waitFor(() => expect(klien.post).toHaveBeenCalledTimes(1));
    expect((klien.post as Mock).mock.calls[0]).toEqual([
      '/hris/izin-jenis',
      {
        nama: 'Duka',
        dibayar: true,
        batas_dibayar_hari: 2,
        tanpa_kepala: true,
        bukti_rahasia: true,
        bukti_galeri: true,
        mundur_koreksi: true,
        wajib_bukti: true,
        aktif: true,
      },
    ]);
  });
});
