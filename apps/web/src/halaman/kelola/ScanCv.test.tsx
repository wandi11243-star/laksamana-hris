import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PindaiCv } from '@laksamana/api';
import { ApiError } from '../../lib/api';
import { ScanCv } from './ScanCv';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn(), post: vi.fn(), navigate: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('react-router', async (asli) => ({ ...(await asli<typeof import('react-router')>()), useNavigate: () => mocks.navigate }));
vi.mock('../../lib/api', async (asli) => ({
  ...(await asli<typeof import('../../lib/api')>()),
  klien: { get: vi.fn(), post: mocks.post },
}));

const hasil: PindaiCv = {
  teks_terbaca: true,
  catatan: '',
  kontak: { nama: 'Budi Santoso', hp: '+6281234567890', email: 'budi@contoh.id', domisili: 'Batam' },
  cocok: { persen: 75, ditemukan: ['ramah', 'teliti', 'bisa excel'], belum: ['sim c'] },
};

function tampil() {
  mocks.useQueryAman.mockReturnValue({
    data: [
      { id: 'w1', posisi: 'Kasir', status: 'BUKA' },
      { id: 'w2', posisi: 'Cook Lama', status: 'TUTUP' },
    ],
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ScanCv />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function bacaCv() {
  fireEvent.change(screen.getByLabelText('Untuk lowongan'), { target: { value: 'w1' } });
  const berkas = new File(['isi'], 'budi.pdf', { type: 'application/pdf' });
  fireEvent.change(screen.getByLabelText(/Berkas CV/), { target: { files: [berkas] } });
  fireEvent.click(screen.getByRole('button', { name: 'Baca CV' }));
  await screen.findByText('Periksa hasil bacaan');
}

beforeEach(() => mocks.post.mockReset());
afterEach(cleanup);

describe('ScanCv', () => {
  it('offers only vacancies that are not closed and needs a file before reading', () => {
    tampil();
    expect(screen.getByRole('option', { name: 'Kasir' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Cook Lama' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Baca CV' })).toBeDisabled();
  });

  it('fills the form from the scan and shows which criteria were found', async () => {
    mocks.post.mockResolvedValueOnce(hasil);
    tampil();
    await bacaCv();
    expect(mocks.post).toHaveBeenCalledWith('/hris/rekrutmen/scan-cv', expect.objectContaining({ cv_nama: 'budi.pdf', lowongan_id: 'w1' }));
    expect(screen.getByLabelText('Nama')).toHaveValue('Budi Santoso');
    expect(screen.getByLabelText('Nomor HP')).toHaveValue('+6281234567890');
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('Ada: ramah')).toBeInTheDocument();
    expect(screen.getByText('Belum terlihat: sim c')).toBeInTheDocument();
  });

  it('saves the corrected data as an application and opens it', async () => {
    mocks.post.mockResolvedValueOnce(hasil).mockResolvedValueOnce({ id: 'lam-9' });
    tampil();
    await bacaCv();
    fireEvent.change(screen.getByLabelText('Nama'), { target: { value: 'Budi S.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan sebagai lamaran' }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/kelola/rekrutmen/lamaran/lam-9'));
    expect(mocks.post).toHaveBeenLastCalledWith(
      '/hris/lowongan/w1/lamaran',
      expect.objectContaining({ nama: 'Budi S.', hp: '+6281234567890', sumber: 'LAINNYA', cv_nama: 'budi.pdf' }),
    );
  });

  it('explains an unreadable photo and still lets HR type the data', async () => {
    mocks.post.mockResolvedValueOnce({
      teks_terbaca: false,
      catatan: 'Foto CV belum bisa dibaca otomatis. Isi datanya sendiri.',
      kontak: { nama: null, hp: null, email: null, domisili: null },
      cocok: null,
    } satisfies PindaiCv);
    tampil();
    await bacaCv();
    expect(screen.getByRole('status')).toHaveTextContent('Foto CV belum bisa dibaca otomatis');
    expect(screen.getByRole('button', { name: 'Simpan sebagai lamaran' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nama'), { target: { value: 'Ani Lestari' } });
    fireEvent.change(screen.getByLabelText('Nomor HP'), { target: { value: '081200000000' } });
    expect(screen.getByRole('button', { name: 'Simpan sebagai lamaran' })).toBeEnabled();
  });

  it('points to Tambah lamaran when the number is already in the archive', async () => {
    mocks.post
      .mockResolvedValueOnce(hasil)
      .mockRejectedValueOnce(new ApiError(409, { code: 'hp_sudah_ada', message: 'ada', details: { kandidat: { nama: 'Budi Lama' } } }));
    tampil();
    await bacaCv();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan sebagai lamaran' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('atas nama Budi Lama');
    expect(screen.getByRole('link', { name: 'Buka Tambah lamaran' })).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});
