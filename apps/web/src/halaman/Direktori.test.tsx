import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { DirektoriKaryawanItem } from '@laksamana/api';
import { Direktori } from './Direktori';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';

vi.mock('../lib/api', async (impor) => {
  const asli = await impor<typeof import('../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn() },
    sesiMati: () => false,
  };
});

const contohData: DirektoriKaryawanItem[] = [
  { id: 'k-1', nama: 'Adit Pratama', jabatan: 'Head Barista', divisi: 'Bar', noHp: '081234567890' },
  { id: 'k-2', nama: 'Bima Saputra', jabatan: null, divisi: 'Kitchen' },
  { id: 'k-3', nama: 'Citra Lestari', jabatan: 'Kasir', divisi: null },
  { id: 'k-4', nama: 'Dewi Anggraini', jabatan: null, divisi: null },
];

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/direktori']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Direktori />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Direktori', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan nama serta jabatan · divisi dan baris tanpa jabatan tanpa pemisah menggantung', async () => {
    const ambil = klien.get as Mock;
    ambil.mockResolvedValue(contohData);
    tampil();

    expect(await screen.findByRole('heading', { name: 'Direktori karyawan' })).toBeTruthy();
    expect(await screen.findByText('Adit Pratama')).toBeTruthy();
    expect(screen.getByText('Head Barista · Bar')).toBeTruthy();

    // Tanpa jabatan: hanya divisi yang tampil, tanpa pemisah "·".
    expect(screen.getByText('Bima Saputra')).toBeTruthy();
    const barisBima = screen.getByText('Bima Saputra').closest('li');
    expect(barisBima?.textContent).toBe('Bima SaputraKitchen');
    expect(barisBima?.textContent).not.toContain('·');

    // Tanpa divisi: hanya jabatan yang tampil, tanpa pemisah "·".
    const barisCitra = screen.getByText('Citra Lestari').closest('li');
    expect(barisCitra?.textContent).toBe('Citra LestariKasir');
    expect(barisCitra?.textContent).not.toContain('·');

    // Tanpa jabatan maupun divisi: hanya nama yang tampil.
    const barisDewi = screen.getByText('Dewi Anggraini').closest('li');
    expect(barisDewi?.textContent).toBe('Dewi Anggraini');
  });

  it('membuka detail dengan tombol Telepon dan WhatsApp, atau pesan bila nomor kosong', async () => {
    const ambil = klien.get as Mock;
    ambil.mockResolvedValue(contohData);
    tampil();

    fireEvent.click(await screen.findByRole('button', { name: /Adit Pratama/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Adit Pratama' });
    expect(within(dialog).getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toBe('https://wa.me/6281234567890');
    expect(within(dialog).getByRole('link', { name: 'Telepon' }).getAttribute('href')).toBe('tel:+6281234567890');
    cleanup();

    ambil.mockResolvedValue(contohData);
    tampil();
    fireEvent.click(await screen.findByRole('button', { name: /Bima Saputra/ }));
    const tanpaNomor = await screen.findByRole('dialog', { name: 'Bima Saputra' });
    expect(within(tanpaNomor).getByText('Nomor HP belum tercatat.')).toBeTruthy();
    expect(within(tanpaNomor).queryByRole('link', { name: 'WhatsApp' })).toBeNull();
  });

  it('mencari nama secara tidak peka huruf besar dan menampilkan pesan saat tidak ada yang cocok', async () => {
    const ambil = klien.get as Mock;
    ambil.mockResolvedValue(contohData);
    tampil();

    await screen.findByText('Adit Pratama');
    const kotakCari = screen.getByLabelText('Cari nama');

    fireEvent.change(kotakCari, { target: { value: 'bImA' } });
    expect(screen.getByText('Bima Saputra')).toBeTruthy();
    expect(screen.queryByText('Adit Pratama')).toBeNull();

    fireEvent.change(kotakCari, { target: { value: 'NamaTidakAda' } });
    expect(screen.getByRole('status').textContent).toContain('Tidak ada yang cocok.');
  });

  it('menyaring karyawan berdasarkan divisi', async () => {
    const ambil = klien.get as Mock;
    ambil.mockResolvedValue(contohData);
    tampil();

    await screen.findByText('Adit Pratama');
    fireEvent.click(screen.getByRole('button', { name: /Semua divisi.*Divisi/ }));
    fireEvent.click(await screen.findByRole('option', { name: 'Kitchen' }));
    expect(screen.getByText('Bima Saputra')).toBeTruthy();
    expect(screen.queryByText('Adit Pratama')).toBeNull();
  });

  it('menampilkan keadaan kosong saat belum ada karyawan', async () => {
    const ambil = klien.get as Mock;
    ambil.mockResolvedValue([]);
    tampil();

    expect(await screen.findByText('Belum ada karyawan.')).toBeTruthy();
  });

  it('menampilkan galat saat gagal memuat lalu berhasil setelah coba lagi', async () => {
    const ambil = klien.get as Mock;
    let gagalSekali = false;
    ambil.mockImplementation(() => {
      if (!gagalSekali) {
        gagalSekali = true;
        return Promise.reject(new Error('putus'));
      }
      return Promise.resolve(contohData);
    });
    tampil();

    expect(await screen.findByText('Gagal memuat direktori karyawan.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Adit Pratama')).toBeTruthy();
  });
});
