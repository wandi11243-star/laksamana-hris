import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LayarIzinNotifikasi } from './LayarIzinNotifikasi';

const push = vi.hoisted(() => ({ izin: 'belum' as string, minta: vi.fn(async () => undefined) }));
vi.mock('../lib/push', () => ({ useIzinPush: () => push }));

const tampil = (url = '/') => render(<MemoryRouter initialEntries={[url]}><LayarIzinNotifikasi /></MemoryRouter>);

afterEach(() => {
  cleanup();
  push.izin = 'belum';
  push.minta.mockClear();
});

describe('LayarIzinNotifikasi', () => {
  it('meminta izin dari layar penuh, lalu memberi jalan keluar bila browser tidak menjawab', async () => {
    tampil();
    expect(screen.getByRole('alertdialog', { name: 'Aktifkan notifikasi' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Lewati dulu' })).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Aktifkan notifikasi' }));
    });
    expect(push.minta).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Lewati dulu' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('tidak tampil setelah dijawab, bila tidak didukung, atau selama kamera terbuka', () => {
    for (const izin of ['diizinkan', 'ditolak', 'tidak-didukung']) {
      push.izin = izin;
      tampil();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      cleanup();
    }
    push.izin = 'belum';
    tampil('/absen?arah=masuk');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
