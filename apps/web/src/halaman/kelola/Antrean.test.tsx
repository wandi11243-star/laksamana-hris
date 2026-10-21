import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { Antrean } from './Antrean';
import { klien } from '../../lib/api';
import { PenyediaAuth } from '../../lib/auth';
import { MS_PENGAMAN_LEMBAR } from '../../lib/gerak';

vi.mock('../../lib/api', () => ({
  ApiError: class extends Error {
    code = '';
    status = 0;
  },
  klien: { get: vi.fn(), post: vi.fn() },
}));

vi.mock('../../komponen/Peta', () => ({
  Peta: () => <div data-testid="peta" />,
}));

const antreanSatu = {
  id: 'k1',
  user_id: 'u1',
  nama: 'Kru Uji',
  divisi: 'bar',
  tanggal_kerja: '2026-10-03',
  arah: 'MASUK',
  waktu: 1760000000000,
  jam: '08:05',
  lokasi_id: null,
  jarak_m: 0,
  dalam_area: true,
  shift_kode: 'PAGI',
  shift_mulai: '08:00',
  shift_selesai: '17:00',
  lintas_hari: false,
  shift_sumber: 'JADWAL',
  dalam_shift: true,
  telat_menit: 0,
  pulang_awal: false,
  kurang_menit: 0,
  target_menit: 540,
  durasi_menit: null,
  curiga: [],
  skor_wajah: 0.2,
  wajah_ok: true,
  status: 'MENUNGGU',
  alasan_antrean: ['TANPA_SHIFT'],
  alasan_kru: 'jadwal belum terbit',
  diputus_oleh: '',
  diputus_at: 0,
  nota: '',
  berubah: 1,
  ada_foto: false,
  foto_url: null,
};

function tampil() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter initialEntries={['/kelola/antrean']}>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <Antrean />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('Antrean putusan', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('setujui mengunci sheet saat menyimpan, lalu menutup sekali', async () => {
    const ambil = klien.get as Mock;
    const kirim = klien.post as Mock;
    ambil.mockImplementation((url: string) => {
      if (String(url).endsWith('/hris/queue')) {
        return Promise.resolve(kirim.mock.calls.length === 0 ? [antreanSatu] : []);
      }
      return Promise.resolve([]);
    });
    let selesaikan!: (v: object) => void;
    kirim.mockImplementationOnce(() => new Promise((s) => { selesaikan = s; }));

    tampil();
    expect((await screen.findAllByText('Kru Uji')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole('button', { name: 'Putuskan' })[0] as HTMLElement);
    expect(await screen.findByRole('dialog', { name: 'Putuskan absen' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Setujui' }));
    // Loading state, not a frozen sheet: spinner text on both actions,
    // an announced status, and Batal locked until the POST settles.
    expect(await screen.findAllByText('Menyimpan…')).toHaveLength(2);
    expect(await screen.findByText('Menyimpan keputusan…')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Batal' })).toBeDisabled();
    // Escape during the save must not start a second close.
    const dialog = screen.getByRole('dialog', { name: 'Putuskan absen' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Putuskan absen' })).toBeTruthy();

    selesaikan({});
    // The backstop timer (no CSS frames in jsdom) unmounts the sheet once.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Putuskan absen' })).toBeNull(), {
      timeout: MS_PENGAMAN_LEMBAR + 2000,
    });
    expect(await screen.findByText(/disetujui/)).toBeTruthy();
    expect(ambil.mock.calls.filter((c) => String(c[0]).endsWith('/hris/queue'))).toHaveLength(2);
    expect(kirim).toHaveBeenCalledTimes(1);
    expect(kirim.mock.calls[0]?.[1]).toMatchObject({ status: 'VALID', berubah: 1 });
  });
});
