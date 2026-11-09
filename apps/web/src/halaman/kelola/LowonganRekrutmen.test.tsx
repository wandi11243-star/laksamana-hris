import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LowonganRekrutmen } from './LowonganRekrutmen';

const mocks = vi.hoisted(() => ({ useQueryAman: vi.fn(), post: vi.fn() }));
vi.mock('../../lib/query-aman', () => ({ useQueryAman: mocks.useQueryAman }));
vi.mock('../../lib/api', () => ({
  ApiError: class ApiError extends Error {
    code = '';
    details = {};
  },
  klien: { get: vi.fn(), post: mocks.post, patch: vi.fn() },
  pesanError: vi.fn(),
}));

describe('LowonganRekrutmen', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('mengirim tolak_sisa saat pilihan ditandai', async () => {
    const lowongan = {
      id: 'low-1',
      permintaan_id: 'req-1',
      posisi: 'Barista',
      jumlah: 2,
      kriteria: '',
      status: 'BUKA',
      berubah: 4,
      diterima: 1,
      hitung: { BARU: 1, DISARING: 1, INTERVIEW: 0, DITAWARI: 1 },
    };
    mocks.useQueryAman.mockImplementation((key: string[]) =>
      key[0] === 'kelola-lowongan-semua'
        ? {
            data: [lowongan],
            isPending: false,
            isError: false,
            refetch: vi.fn(),
          }
        : { data: [], isPending: false, isError: false, refetch: vi.fn() },
    );
    mocks.post.mockResolvedValue({});
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <LowonganRekrutmen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tutup lowongan' }));
    expect(
      screen.getByText(/Tolak semua 3 lamaran yang masih berjalan/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Tutup lowongan' }).at(-1)!,
    );
    await waitFor(() =>
      expect(mocks.post).toHaveBeenCalledWith('/hris/lowongan/low-1/tutup', {
        berubah: 4,
        tolak_sisa: true,
      }),
    );
  });
});
