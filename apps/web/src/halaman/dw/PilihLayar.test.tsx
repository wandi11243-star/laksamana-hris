import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbsenDw } from './AbsenDw';
import { PilihBeranda, PilihLayar } from './PilihLayar';

let hasil: { isPending: boolean; data?: { jenis?: string } } = { isPending: false, data: { jenis: 'DW' } };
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

  it('absen DW memberi pesan segera aktif', () => {
    render(<AbsenDw />);
    expect(screen.getByText('Absen DW segera aktif')).toBeTruthy();
  });
});
