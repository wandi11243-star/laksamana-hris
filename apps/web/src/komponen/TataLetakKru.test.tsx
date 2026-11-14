import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKru } from './TataLetakKru';

vi.mock('../lib/auth', () => ({ useAuth: () => ({ sesi: { nama: 'Kru Uji' } }) }));
vi.mock('../lib/pasang', () => ({ usePasang: () => ({ standalone: true, bisaPasang: false }) }));
vi.mock('../lib/versi', () => ({ useVersiBaru: () => ({ ada: false }) }));
vi.mock('../lib/fitur', () => ({ cekFitur: () => ({}), pesanFitur: () => [] }));

function tampil(path: string) {
  render(<MemoryRouter initialEntries={[path]}><Routes><Route element={<TataLetakKru />}>
    <Route path="*" element={<div><p>Isi halaman</p><Link to="/">Kembali</Link></div>} />
  </Route></Routes></MemoryRouter>);
}

describe('TataLetakKru', () => {
  afterEach(cleanup);

  it('sapaan ringkas hanya di beranda dan hilang ketika pindah tab', () => {
    tampil('/');
    expect(screen.getByText('Kru Uji')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Buka akun' })).toHaveAttribute('href', '/profil');
    expect(screen.queryByRole('button', { name: 'Keluar' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Pengajuan' }));
    expect(screen.queryByText('Kru Uji')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Utama' })).toBeTruthy();
  });

  it('tab Pengajuan tetap aktif pada route daftar pengajuan', () => {
    tampil('/pengajuan/saya');
    expect(screen.getByRole('link', { name: 'Pengajuan' })).toHaveAttribute('aria-current', 'page');
  });

  it('tab bar disembunyikan pada route formulir pengajuan', () => {
    tampil('/pengajuan/cuti');
    expect(screen.queryByRole('navigation', { name: 'Utama' })).toBeNull();
  });

  it('absen tanpa header dan tab, lalu tab pulih saat meninggalkan absen', () => {
    tampil('/');
    fireEvent.click(screen.getByRole('link', { name: 'Absen' }));
    expect(screen.getByText('Isi halaman')).toBeTruthy();
    expect(screen.queryByText('Kru Uji')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--tinggi-nav')).toBe('0px');
    fireEvent.click(screen.getByRole('link', { name: 'Kembali' }));
    expect(screen.getByRole('navigation', { name: 'Utama' })).toBeTruthy();
    expect(screen.getByText('Kru Uji')).toBeTruthy();
  });
});
