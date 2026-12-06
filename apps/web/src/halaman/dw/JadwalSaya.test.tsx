import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenyediaAuth } from '../../lib/auth';
import { JadwalSaya } from './JadwalSaya';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ data }), { status });
}

const baris = (id: string, tgl: string, mulai: string, divisi = 'floor') => ({
  id, tgl, mulai, selesai: '23:00', divisi, posisi: 'Waiter/Waitress', status: 'DISETUJUI', catatan: '',
});

function tampil(balas: Response) {
  global.fetch = vi.fn(async () => balas) as never;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth><JadwalSaya /></PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Jadwal shift saya', () => {
  it('mengelompokkan per tanggal, menandai hari ini, memberi chip divisi dan posisi', async () => {
    tampil(json({
      dw_id: 'DW1', hari_ini: '2026-11-19', dari: '2026-11-12', sampai: '2026-12-19',
      rows: [baris('a', '2026-11-18', '18:00'), baris('b', '2026-11-19', '18:00'), baris('c', '2026-11-19', '10:00', 'bar')],
    }));
    expect(await screen.findByRole('heading', { name: 'Jadwal shift saya' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Daftar' }));
    const hariIni = await screen.findByRole('region', { name: /19 November 2026/ });
    expect(hariIni).toHaveAttribute('aria-current', 'date');
    expect(hariIni.textContent).toContain('Hari ini');
    expect(hariIni.textContent).toContain('10:00–23:00');
    expect(hariIni.textContent).toContain('Bar');
    expect(hariIni.textContent).toContain('Waiter/Waitress');
    expect(screen.getByRole('region', { name: /18 November 2026/ })).not.toHaveAttribute('aria-current');
    expect(screen.getAllByText('Belum')).toHaveLength(3);
  });

  it('menampilkan hasil hadir, jam absen dan tanda lupa absen pulang', async () => {
    tampil(json({
      dw_id: 'DW1', hari_ini: '2026-11-19', dari: '', sampai: '',
      absen_dw: { aktif: false, alasan: 'belum_aktif', mulai: '2026-12-01' },
      rows: [
        { ...baris('a', '2026-11-18', '10:00'), hadir: 'TELAT', hadir_sumber: 'ABSEN', absen: { masuk: '10:12', pulang: null, lupa_pulang: true, masuk_status: 'VALID' } },
        { ...baris('b', '2026-11-17', '10:00'), hadir: 'ALFA', hadir_sumber: 'ABSEN', absen: null },
      ],
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Daftar' }));
    expect(await screen.findByText('Telat')).toBeTruthy();
    expect(screen.getByText('Masuk 10:12')).toBeTruthy();
    expect(screen.getByText('Lupa absen pulang')).toBeTruthy();
    expect(screen.getByText('Tidak hadir')).toBeTruthy();
    expect(screen.getByText('Absen DW mulai 1 Desember 2026.')).toBeTruthy();
  });

  it('keadaan kosong menjelaskan apa yang akan muncul', async () => {
    tampil(json({ dw_id: 'DW1', hari_ini: '2026-11-19', dari: '', sampai: '', rows: [] }));
    expect(await screen.findByText('Belum ada shift.')).toBeTruthy();
  });

  it('galat server tampil dengan tombol coba lagi', async () => {
    tampil(new Response(JSON.stringify({ error: { code: 'bukan_dw', message: 'x' } }), { status: 403 }));
    expect(await screen.findByRole('button', { name: /Coba lagi/ })).toBeTruthy();
  });

  it('mendaftar DW dadakan dengan lencana status dan catatan penolakan', async () => {
    tampil(json({
      dw_id: 'DW1', hari_ini: '2026-11-19', dari: '2026-11-12', sampai: '2026-12-19',
      rows: [],
      dadakan: [
        { tgl: '2026-11-18', masuk: '09:00', pulang: '15:00', status: 'MENUNGGU', catatan: '' },
        { tgl: '2026-11-17', masuk: '09:00', pulang: null, status: 'DISAHKAN', catatan: '' },
        { tgl: '2026-11-16', masuk: '10:00', pulang: '16:00', status: 'DITOLAK', catatan: 'Tidak ada permintaan' },
      ],
    }));
    const kotak = await screen.findByRole('region', { name: 'Absen tanpa penugasan' });
    expect(kotak.textContent).toContain('Menunggu disahkan');
    expect(kotak.textContent).toContain('Disahkan');
    expect(kotak.textContent).toContain('Ditolak');
    expect(kotak.textContent).toContain('Tidak dibayar. Tidak ada permintaan');
    expect(kotak.textContent).toContain('Masuk 09:00 · Pulang 15:00');
    expect(screen.queryByText('Belum ada shift.')).toBeNull();
  });

  it('shows a calendar by default and lists the shifts of a tapped day', async () => {
    tampil(json({
      dw_id: 'DW1', hari_ini: '2026-11-19', dari: '2026-11-12', sampai: '2026-12-19',
      rows: [baris('a', '2026-11-18', '18:00'), baris('b', '2026-11-25', '10:00', 'bar')],
    }));
    expect(await screen.findByRole('grid', { name: /November 2026/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /25 November 2026, 1 shift/ }));
    const detail = screen.getByRole('region', { name: /Shift 25 November 2026/ });
    expect(detail.textContent).toContain('10:00–23:00');
    fireEvent.click(screen.getByRole('button', { name: /20 November 2026, tidak ada shift/ }));
    expect(screen.getByText('Tidak ada shift di tanggal ini.')).toBeTruthy();
  });
});
