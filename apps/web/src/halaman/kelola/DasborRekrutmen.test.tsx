import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DasborRekrutmen } from '@laksamana/api';
import { DasborRekrutmenHalaman } from './DasborRekrutmen';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/api', () => ({ klien: { get: vi.fn() } }));

const penuh: DasborRekrutmen = {
  kartu: { orang_dibutuhkan: 5, kandidat_proses: 9, buffer_siap: 7, rata_proses_hr: 12.5, rata_contoh: 4, rata_bulan: 6, perlu_ditindak: 3 },
  berjalan: [
    {
      id: 'pm-1', posisi: 'Barista', divisi_nama: 'Bar', level: 'CREW', mendesak: true, ditunda: false,
      jumlah: 2, terisi: 1, lowongan_status: 'BUKA',
      tahap: { BARU: 2, DISARING: 1, INTERVIEW: 0, DITAWARI: 1, DITERIMA: 1 }, proses_hr: 18, target: 14, lewat: true,
    },
    {
      id: 'pm-2', posisi: 'Cook', divisi_nama: 'Kitchen', level: null, mendesak: false, ditunda: true,
      jumlah: 1, terisi: 0, lowongan_status: 'DRAF',
      tahap: { BARU: 0, DISARING: 0, INTERVIEW: 0, DITAWARI: 0, DITERIMA: 0 }, proses_hr: 3, target: 21, lewat: false,
    },
  ],
  perlu_ditindak: [
    { jenis: 'PERMINTAAN_BARU', ref: 'pm-9', teks: 'Permintaan Kasir menunggu pemeriksaan HR sejak 2 hari lalu.' },
    { jenis: 'DRAF_BELUM_TERBIT', ref: 'pm-2', teks: 'Lowongan Cook masih draf, belum diterbitkan.' },
    { jenis: 'LAMARAN_LEWAT_BATAS', ref: 'lm-7', teks: 'Bima (Barista) lewat 4 hari di tahap Disaring.' },
  ],
};

function tampil(hasil: object) {
  mocks.useQueryAman.mockReturnValue(hasil);
  render(
    <MemoryRouter>
      <DasborRekrutmenHalaman />
    </MemoryRouter>,
  );
}
afterEach(cleanup);

describe('DasborRekrutmenHalaman', () => {
  it('shows the five summary figures', () => {
    tampil({ data: penuh, isPending: false, isError: false });
    const ringkas = screen.getByRole('region', { name: 'Ringkasan rekrutmen' });
    expect(within(ringkas).getByText('5')).toBeInTheDocument();
    expect(within(ringkas).getByText('9')).toBeInTheDocument();
    expect(within(ringkas).getByText('7')).toBeInTheDocument();
    expect(within(ringkas).getByText('Buffer siap dipanggil')).toBeInTheDocument();
    expect(within(ringkas).getByText('12,5 hari')).toBeInTheDocument();
    expect(within(ringkas).getByText('4 permintaan selesai dalam 6 bulan')).toBeInTheDocument();
    expect(within(ringkas).getByText('3')).toBeInTheDocument();
  });

  it('lists running requests with seats, level, flags and the HR clock', () => {
    tampil({ data: penuh, isPending: false, isError: false });
    expect(screen.getByText('1 dari 2 orang')).toBeInTheDocument();
    expect(screen.getByText('Mendesak')).toBeInTheDocument();
    expect(screen.getByText('Ditunda')).toBeInTheDocument();
    expect(screen.getByText('Hari ke-18 dari 14')).toHaveClass('text-coral-dark');
    expect(screen.getByText('Hari ke-3 dari 21')).not.toHaveClass('text-coral-dark');
    expect(screen.getByText(/Bar · Crew/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Baru 2, Disaring 1, Wawancara 0, Ditawari 1, Diterima 1' })).toBeInTheDocument();
  });

  it('sends each item to the page that handles it', () => {
    tampil({ data: penuh, isPending: false, isError: false });
    expect(screen.getByRole('link', { name: 'Periksa' })).toHaveAttribute('href', '/kelola/rekrutmen/kebutuhan');
    expect(screen.getByRole('link', { name: 'Lengkapi' })).toHaveAttribute('href', '/kelola/rekrutmen/lowongan');
    expect(screen.getByRole('link', { name: 'Buka' })).toHaveAttribute('href', '/kelola/rekrutmen/lamaran/lm-7');
  });

  it('says so when nothing is running or pending, and when there is no average yet', () => {
    tampil({
      data: {
        kartu: { orang_dibutuhkan: 0, kandidat_proses: 0, buffer_siap: 0, rata_proses_hr: null, rata_contoh: 0, rata_bulan: 6, perlu_ditindak: 0 },
        berjalan: [],
        perlu_ditindak: [],
      },
      isPending: false,
      isError: false,
    });
    expect(screen.getByText('Tidak ada kebutuhan yang sedang dicari')).toBeInTheDocument();
    expect(screen.getByText('Tidak ada yang perlu ditindak sekarang.')).toBeInTheDocument();
    expect(screen.getByText('Belum ada permintaan selesai dalam 6 bulan')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows loading and error states', () => {
    tampil({ data: undefined, isPending: true, isError: false });
    expect(screen.getByRole('status')).toHaveTextContent('Memuat dashboard');
    cleanup();
    tampil({ data: undefined, isPending: false, isError: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Dashboard belum bisa dimuat');
  });
});
