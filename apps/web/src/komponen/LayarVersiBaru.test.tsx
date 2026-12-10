import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LayarVersiBaru } from './LayarVersiBaru';

const versi = vi.hoisted(() => ({ ada: true, muat: vi.fn() }));
vi.mock('../lib/versi', () => ({ useVersiBaru: () => versi }));

const tampil = (url: string) => render(<MemoryRouter initialEntries={[url]}><LayarVersiBaru /></MemoryRouter>);

afterEach(() => {
  cleanup();
  versi.ada = true;
  versi.muat.mockClear();
});

describe('LayarVersiBaru', () => {
  it('menutup layar sampai Muat ulang ditekan', () => {
    tampil('/jadwal-saya');
    expect(screen.getByRole('alertdialog', { name: 'Versi baru tersedia' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Muat ulang' }));
    expect(versi.muat).toHaveBeenCalledOnce();
  });

  it('menunggu selama kamera absen atau daftar wajah terbuka', () => {
    tampil('/absen?arah=masuk');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    cleanup();
    tampil('/daftar-wajah');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('tidak tampil tanpa versi baru', () => {
    versi.ada = false;
    tampil('/');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
