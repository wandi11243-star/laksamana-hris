import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { NodeStruktur } from '@laksamana/api';
import { GantiAtasan } from './GantiAtasan';
import { klien } from '../../../lib/api';
import { PenyediaAuth } from '../../../lib/auth';
import { galat } from '../../../lib/test-galat';

vi.mock('../../../lib/api', async (impor) => {
  const asli = await impor<typeof import('../../../lib/api')>();
  return {
    ...asli,
    klien: { get: vi.fn(), patch: vi.fn() },
    sesiMati: () => false,
  };
});

const n = (user_id: string, nama: string, atasan_user_id: string | null): NodeStruktur => ({
  user_id, nama, jabatan: 'Staf', level_urutan: 1, divisi_id: 1, divisi: 'Bar', atasan_user_id, atasan_otomatis: false,
});
const semua = [n('kb', 'Kepala Bar', null), n('kk', 'Kepala Kitchen', null), n('ka', 'Kru A', 'kb')];

function tampil(usulan: Parameters<typeof GantiAtasan>[0]['usulan'], tersimpan = vi.fn()) {
  const qc = new QueryClient();
  render(
    <MemoryRouter>
      <QueryClientProvider client={qc}>
        <PenyediaAuth>
          <GantiAtasan usulan={usulan} semua={semua} tutup={vi.fn()} tersimpan={tersimpan} />
        </PenyediaAuth>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return tersimpan;
}

describe('Ganti atasan', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('menyimpan atasan baru dengan versi terbaru dan tanggal berlaku', async () => {
    (klien.get as Mock).mockResolvedValue({ berubah: 7 });
    (klien.patch as Mock).mockResolvedValue({});
    const tersimpan = tampil({ userId: 'ka', atasanId: 'kk', pakaiPemilih: false });
    expect(await screen.findByText('Pindahkan Kru A ke bawah Kepala Kitchen?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(klien.patch).toHaveBeenCalledTimes(1));
    const [url, body] = (klien.patch as Mock).mock.calls[0]!;
    expect(url).toBe('/hris/kelola/karyawan/ka');
    expect(body).toMatchObject({ atasan_user_id: 'kk', berubah: 7 });
    expect(body.berlaku_dari).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(tersimpan).toHaveBeenCalledWith('Kru A sekarang di bawah Kepala Kitchen.');
  });

  it('menolak bawahan sendiri sebagai atasan tanpa memanggil server', async () => {
    tampil({ userId: 'kb', atasanId: 'ka', pakaiPemilih: false });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Simpan perubahan' }) as HTMLButtonElement).disabled
      || screen.getByRole('button', { name: 'Simpan perubahan' }).getAttribute('data-disabled') !== null).toBe(true);
    expect(klien.patch).not.toHaveBeenCalled();
  });

  it('galat simpan berkode menampilkan pesan Indonesia', async () => {
    (klien.get as Mock).mockResolvedValue({ berubah: 7 });
    (klien.patch as Mock).mockRejectedValueOnce(galat('karyawan_nonaktif', 'Nonaktif.'));
    tampil({ userId: 'ka', atasanId: 'kk', pakaiPemilih: false });
    expect(await screen.findByText('Pindahkan Kru A ke bawah Kepala Kitchen?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan' }));
    expect(await screen.findByText(/hanya untuk karyawan aktif/i)).toBeTruthy();
  });
});
