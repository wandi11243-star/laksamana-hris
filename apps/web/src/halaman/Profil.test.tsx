import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { Profil } from './Profil';
import { PenyediaAuth } from '../lib/auth';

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

  it('tanpa baris data aplikasi: hanya sesi dan tombol keluar', () => {
    tampil();
    expect(screen.getByRole('heading', { name: /profil/i })).toBeTruthy();
    expect(screen.queryByText(/data aplikasi/i)).toBeNull();
    expect(screen.queryByRole('link', { name: /siapkan/i })).toBeNull();
    expect(screen.getByRole('button', { name: /keluar/i })).toBeTruthy();
  });
});
