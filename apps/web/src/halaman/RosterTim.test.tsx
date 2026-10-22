import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { RosterTim } from './RosterTim';
import { klien } from '../lib/api';
import { PenyediaAuth } from '../lib/auth';
import { tanggalKini } from './jadwal';

const HARI = tanggalKini();

vi.mock('../lib/api', () => ({
  ApiError: class extends Error {
    code = '';
    status = 0;
  },
  klien: { get: vi.fn(), post: vi.fn() },
  sesiMati: () => false,
}));

const divisi = [{ id: 'd1', kode: 'bar', nama: 'Bar', jenis: 'shift' }];

const roster = {
  dari: HARI,
  sampai: HARI,
  divisi: 'bar',
  hari: [
    {
      tanggal: HARI,
      kru: [
        {
          user_id: 'u-1', nama: 'Kru Uji', jabatan: 'Cook', divisi: { kode: 'bar', nama: 'Bar' },
          milik_sendiri: true, status: 'Dijadwalkan',
          shift: { kode: 'PAGI', nama: 'Pagi', warna: '#fff', mulai: '08:00', selesai: '17:00', lintas_hari: false, blok: [{ mulai: '08:00', selesai: '17:00' }], libur: false },
        },
        {
          user_id: 'u-2', nama: 'Kru Libur', jabatan: null, divisi: { kode: 'bar', nama: 'Bar' },
          milik_sendiri: false, status: 'Tidak masuk',
          shift: { kode: 'OFF', nama: 'Off', warna: '#eee', mulai: '', selesai: '', lintas_hari: false, blok: [], libur: true },
        },
        {
          user_id: 'u-3', nama: 'Kru Kosong', jabatan: null, divisi: { kode: 'bar', nama: 'Bar' },
          milik_sendiri: false, status: 'Belum diatur', shift: null,
        },
      ],
      jumlah: { dijadwalkan: 1, tidak_masuk: 1, belum_diatur: 1 },
    },
  ],
  masalah: [],
};

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru Uji');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/roster']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <RosterTim />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('RosterTim', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('menampilkan tiga kategori dengan hitungan dan tanpa titik warna', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      return Promise.resolve(roster);
    });
    tampil();

    expect(await screen.findByRole('heading', { name: /roster tim/i })).toBeTruthy();
    expect(await screen.findByText(/1 dijadwalkan/i)).toBeTruthy();
    expect(screen.getByText(/Kru Uji/)).toBeTruthy();
    expect(screen.getByText(/Kru Libur/)).toBeTruthy();
    expect(screen.getByText(/Kru Kosong/)).toBeTruthy();
    expect(screen.queryByText(/belum ada jadwal kerja yang terisi/i)).toBeNull();
    // Jam tampil sebagai teks, bukan sekadar titik warna.
    expect(screen.getAllByText(/08:00–17:00/).length).toBeGreaterThan(0);
  });

  it('kosong menampilkan pesan yang benar, bukan nol masuk', async () => {
    const ambil = klien.get as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      return Promise.resolve({ ...roster, hari: [{ tanggal: HARI, kru: [], jumlah: { dijadwalkan: 0, tidak_masuk: 0, belum_diatur: 0 } }] });
    });
    tampil();
    expect(await screen.findByText(/belum ada jadwal kerja yang terisi/i)).toBeTruthy();
  });

  it('detail kru membuka lembar baca-saja dan error bisa dicoba lagi', async () => {
    const ambil = klien.get as Mock;
    let gagalSekali = false;
    ambil.mockImplementation((url: string) => {
      if (String(url).startsWith('/hris/tim/divisi')) return Promise.resolve(divisi);
      if (!gagalSekali) {
        gagalSekali = true;
        return Promise.reject(new Error('putus'));
      }
      return Promise.resolve(roster);
    });
    tampil();
    expect(await screen.findByText(/gagal memuat roster tim/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /coba lagi/i }));
    expect(await screen.findByText(/Kru Uji/)).toBeTruthy();

    fireEvent.click((await screen.findAllByRole('button', { name: /kru uji/i }))[0] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: /shift kru uji/i })).toBeTruthy();
    expect(screen.getByText(/jadwal tim baca-saja/i)).toBeTruthy();
  });
});
