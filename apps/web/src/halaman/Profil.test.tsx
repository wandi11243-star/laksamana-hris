import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Profil } from './Profil';
import { PenyediaAuth } from '../lib/auth';
import type { DataAplikasi } from '../lib/data';

const keadaan = vi.hoisted(() => ({ data: {} as DataAplikasi }));

vi.mock('../lib/data', async (impor) => ({
  ...((await impor()) as object),
  useDataAplikasi: () => keadaan.data,
}));

function dataDasar(isi: Partial<DataAplikasi>): DataAplikasi {
  return {
    status: 'siap',
    manifes: null,
    rev: 'r1',
    revAktif: 'r1',
    pembaruan: false,
    totalByte: 24_390_949,
    selesaiByte: 24_390_949,
    urlAktif: '',
    selesaiBerkas: [],
    galat: '',
    jenisGalat: null,
    peringatanRuang: '',
    unduh: async () => {},
    periksaUlang: async () => {},
    ...isi,
  };
}

function tampil() {
  localStorage.setItem('hris_token', 't');
  localStorage.setItem('hris_nama', 'Kru');
  render(
    <MemoryRouter>
      <PenyediaAuth>
        <Profil />
      </PenyediaAuth>
    </MemoryRouter>,
  );
}

describe('Profil', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('menampilkan ukuran dari manifes dan tombol periksa', async () => {
    const periksaUlang = vi.fn(async () => {});
    keadaan.data = dataDasar({ periksaUlang });
    tampil();
    await waitFor(() => expect(screen.getByText(/data aplikasi: siap · 24,4 mb/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /periksa & unduh ulang/i }));
    expect(periksaUlang).toHaveBeenCalledTimes(1);
  });

  it('tanpa tombol hapus', () => {
    keadaan.data = dataDasar({});
    tampil();
    expect(screen.queryByRole('button', { name: /hapus/i })).toBeNull();
  });
});
