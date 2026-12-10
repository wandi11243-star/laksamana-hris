import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { UpahDw } from './UpahDw';

const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });
const rinci = (extra: Record<string, unknown>) => ({
  ajuan_id: 'A1', tgl: '2026-11-03', divisi: 'floor', posisi: 'Waiter/Waitress', mulai: '10:00', selesai: '18:00',
  jam: 8, tarif: 100000, tambahan: 20000, jumlah: 120000, hadir: 'HADIR', dibayar: true, ...extra,
});
const upah = (extra: Record<string, unknown> = {}) => ({
  minggu: { dari: '2026-11-02', sampai: '2026-11-08' }, total: 220000, shift_dibayar: 2,
  rincian: [
    rinci({}),
    rinci({ ajuan_id: 'A2', tgl: '2026-11-04', tambahan: 0, jumlah: 100000, hadir: 'HADIR' }),
    rinci({ ajuan_id: 'A3', tgl: '2026-11-05', hadir: 'ALFA', dibayar: false, jumlah: 100000, tambahan: 0 }),
  ],
  status_bayar: 'BELUM', catatan_bayar: null, ...extra,
});

function tampil(data: unknown) {
  global.fetch = vi.fn(async () => json(data)) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><UpahDw /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Upah mingguan DW', () => {
  it('total besar, status belum dibayar, rincian dengan tarif plus tambahan, tidak hadir tidak dibayar', async () => {
    tampil(upah());
    expect(await screen.findByText('Rp220.000')).toBeTruthy();
    expect(screen.getByText('Belum dibayar')).toBeTruthy();
    expect(screen.getByText('2 shift dibayar')).toBeTruthy();
    const daftar = screen.getByRole('list', { name: 'Rincian per shift' });
    const pertama = daftar.children[0] as HTMLElement;
    expect(pertama.textContent).toContain('Tarif Rp100.000 + tambahan Rp20.000');
    expect(pertama.textContent).toContain('Rp120.000');
    expect(pertama.textContent).toContain('10:00–18:00 · 8 jam');
    const alfa = daftar.children[2] as HTMLElement;
    expect(alfa.textContent).toContain('Tidak dibayar');
    expect(alfa.querySelector('.line-through')?.textContent).toBe('Rp100.000');
  });

  it('shift yang belum disetujui HR tidak menampilkan nominal', async () => {
    tampil(upah({
      total: 100000, menunggu_setuju: 1,
      rincian: [
        rinci({ tarif: null, tambahan: null, jumlah: null, disetujui: false }),
        rinci({ ajuan_id: 'A2', tgl: '2026-11-04', tambahan: 0, jumlah: 100000, disetujui: true }),
      ],
    }));
    expect(await screen.findByText(/1 shift menunggu disetujui HR/)).toBeTruthy();
    expect(screen.getByText('Total upah').nextElementSibling?.textContent).toBe('Rp100.000');
    const daftar = screen.getByRole('list', { name: 'Rincian per shift' });
    const pertama = daftar.children[0] as HTMLElement;
    expect(pertama.textContent).toContain('Menunggu disetujui');
    expect(pertama.textContent).not.toContain('Rp');
  });

  it('lunas dengan catatan bayar, dan penjelasan lupa pulang tetap dibayar', async () => {
    tampil(upah({ status_bayar: 'LUNAS', catatan_bayar: 'Transfer 9 Nov' }));
    expect(await screen.findByText('Lunas')).toBeTruthy();
    expect(screen.getByText('Transfer 9 Nov')).toBeTruthy();
    expect(screen.getByText(/Lupa absen pulang tetap dibayar/)).toBeTruthy();
  });

  it('pindah minggu meminta tanggal Senin minggu lain; minggu depan mati di minggu ini', async () => {
    tampil(upah());
    await screen.findByText('Rp220.000');
    expect(screen.getByRole('button', { name: 'Minggu berikutnya' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Minggu sebelumnya' }));
    await waitFor(() => expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2));
    const [awal, kedua] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]).split('minggu=')[1] as string);
    const selisih = (Date.parse(`${awal}T00:00:00Z`) - Date.parse(`${kedua}T00:00:00Z`)) / 86_400_000;
    expect(selisih).toBe(7);
  });

  it('minggu kosong', async () => {
    tampil(upah({ rincian: [], total: 0, shift_dibayar: 0 }));
    expect(await screen.findByText('Tidak ada shift di minggu ini.')).toBeTruthy();
  });
});
