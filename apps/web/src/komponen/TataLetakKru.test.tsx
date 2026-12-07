import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TataLetakKru } from './TataLetakKru';

let dataToday: { jenis?: string } | undefined;
vi.mock('../lib/today', () => ({ useToday: () => ({ data: dataToday, isPending: false }) }));
vi.mock('../lib/auth', () => ({ useAuth: () => ({ sesi: { nama: 'Kru Uji' } }) }));
vi.mock('../lib/pasang', () => ({ usePasang: () => ({ standalone: true, bisaPasang: false }) }));
vi.mock('../lib/versi', () => ({ useVersiBaru: () => ({ ada: false }) }));
let jumlahInbox = 0;
vi.mock('../lib/inbox', () => ({ useJumlahInbox: () => jumlahInbox }));
vi.mock('../lib/fitur', () => ({ cekFitur: () => ({}), pesanFitur: () => [] }));

function tampil(path: string) {
  render(<MemoryRouter initialEntries={[path]}><Routes><Route element={<TataLetakKru />}>
    <Route path="*" element={<div><p>Isi halaman</p><Link to="/">Kembali</Link></div>} />
  </Route></Routes></MemoryRouter>);
}

describe('TataLetakKru', () => {
  afterEach(() => {
    cleanup();
    dataToday = undefined;
    jumlahInbox = 0;
  });

  it('login DW: lima tab pendek (Absen, Jadwal, Riwayat, Upah, Profil)', () => {
    dataToday = { jenis: 'DW' };
    tampil('/jadwal-saya');
    const nav = screen.getByRole('navigation', { name: 'Utama' });
    const tautan = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent);
    expect(tautan).toEqual(['Absen', 'Jadwal', 'Riwayat', 'Upah', 'Profil']);
    expect(screen.getByRole('link', { name: 'Jadwal' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Pengajuan' })).toBeNull();
  });

  it('login DW membuka URL kru lain: dialihkan ke beranda', () => {
    dataToday = { jenis: 'DW' };
    render(<MemoryRouter initialEntries={['/pengajuan/cuti']}><Routes>
      <Route element={<TataLetakKru />}>
        <Route path="/" element={<p>Halaman awal DW</p>} />
        <Route path="*" element={<p>Halaman kru</p>} />
      </Route>
    </Routes></MemoryRouter>);
    expect(screen.getByText('Halaman awal DW')).toBeTruthy();
    expect(screen.queryByText('Halaman kru')).toBeNull();
  });

  it('tab Inbox menampilkan jumlah yang belum dibaca', () => {
    dataToday = { jenis: 'KARYAWAN' };
    jumlahInbox = 3;
    tampil('/');
    const inbox = within(screen.getByRole('navigation', { name: 'Utama' })).getByRole('link', { name: /Inbox/ });
    expect(inbox).toHaveAttribute('href', '/inbox');
    expect(inbox.textContent).toContain('3');
  });

  it('karyawan melihat lima tab, Riwayat pindah ke panel Beranda', () => {
    dataToday = { jenis: 'KARYAWAN' };
    tampil('/riwayat');
    expect(screen.getByRole('link', { name: 'Pengajuan' })).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: 'Utama' })).queryByRole('link', { name: 'Riwayat' })).toBeNull();
  });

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
