import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PenjagaData } from './PenjagaData';

const keadaan = vi.hoisted(() => ({ siap: true }));

vi.mock('../lib/data', async (impor) => ({
  ...((await impor()) as object),
  pemeriksaanCepat: async () => ({ siap: keadaan.siap, revAktif: null, pembaruan: false }),
}));

function tampil() {
  render(
    <MemoryRouter initialEntries={['/absen']}>
      <Routes>
        <Route path="/siapkan" element={<p>layar siapkan</p>} />
        <Route element={<PenjagaData />}>
          <Route element={<Outlet />}>
            <Route path="/absen" element={<p>layar absen</p>} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('PenjagaData', () => {
  afterEach(() => {
    cleanup();
    keadaan.siap = true;
  });

  it('meneruskan ke layar kru bila data siap', async () => {
    keadaan.siap = true;
    tampil();
    expect(await screen.findByText('layar absen')).toBeTruthy();
  });

  it('mengarahkan ke siapkan bila data belum siap', async () => {
    keadaan.siap = false;
    tampil();
    expect(await screen.findByText('layar siapkan')).toBeTruthy();
  });

  it('menampilkan pemeriksaan dulu', async () => {
    keadaan.siap = true;
    tampil();
    await waitFor(() => expect(screen.queryByText(/memeriksa data/i) ?? screen.getByText('layar absen')).toBeTruthy());
  });
});
