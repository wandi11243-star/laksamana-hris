import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbsenDw } from './AbsenDw';
import { PilihBeranda, PilihLayar } from './PilihLayar';

const muatUlang = vi.fn();
let hasil: { isPending: boolean; isError?: boolean; error?: unknown; refetch?: () => void; data?: Record<string, unknown> } = { isPending: false, data: { jenis: 'DW' } };
vi.mock('../../lib/today', () => ({ useToday: () => hasil }));

function tampil() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route index element={<PilihBeranda kru={<p>Beranda kru</p>} />} />
        <Route path="jadwal-saya" element={<p>Jadwal DW</p>} />
        <Route path="absen" element={<PilihLayar kru={<p>Absen kru</p>} dw={<AbsenDw />} />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('PilihLayar', () => {
  it('DW: beranda membawa ke jadwal shift saya', () => {
    hasil = { isPending: false, data: { jenis: 'DW' } };
    tampil();
    expect(screen.getByText('Jadwal DW')).toBeTruthy();
  });

  it('karyawan: beranda tetap beranda kru', () => {
    hasil = { isPending: false, data: { jenis: 'KARYAWAN' } };
    tampil();
    expect(screen.getByText('Beranda kru')).toBeTruthy();
  });

  it('belum tahu jenisnya: tidak menampilkan layar kru dulu', () => {
    hasil = { isPending: true };
    tampil();
    expect(screen.queryByText('Beranda kru')).toBeNull();
    expect(screen.queryByText('Jadwal DW')).toBeNull();
  });

  it('menunggu jawaban: tidak kosong, ada keterangan memuat', async () => {
    hasil = { isPending: true };
    tampil();
    expect(await screen.findByText('Memuat…')).toBeTruthy();
  });

  it('gagal memuat: pesan dan tombol Coba lagi, bukan layar kosong', () => {
    hasil = { isPending: false, isError: true, error: { code: 'timeout' }, refetch: muatUlang };
    tampil();
    expect(screen.getByText('Gagal memuat.')).toBeTruthy();
    expect(screen.getByText(/terlalu lama menjawab/)).toBeTruthy();
    expect(screen.queryByText('Beranda kru')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Coba lagi/ }));
    expect(muatUlang).toHaveBeenCalledTimes(1);
  });

  it('absen DW yang belum dibuka memberi pesan tenang tanpa tombol absen', () => {
    hasil = { isPending: false, data: { jenis: 'DW', absen_dw: { aktif: false, alasan: 'divisi', mulai: '2026-12-01' }, ajuan_hari_ini: [] } as never };
    render(<MemoryRouter><AbsenDw /></MemoryRouter>);
    expect(screen.getByText('Absen DW belum dibuka untuk divisimu.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Absen masuk/ })).toBeNull();
  });
});
