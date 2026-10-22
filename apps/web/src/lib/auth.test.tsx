import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PenyediaAuth, useAuth } from './auth';
import { queryClient } from './query';

const { apiMasuk, apiKeluar } = vi.hoisted(() => ({
  apiMasuk: vi.fn(),
  apiKeluar: vi.fn(),
}));

vi.mock('./api', () => ({ masuk: apiMasuk, keluar: apiKeluar }));

function PengalihAkun() {
  const auth = useAuth();
  return (
    <>
      <button onClick={() => void auth.masuk('admin', '1234')}>Masuk akun lain</button>
      <button onClick={() => void auth.keluar()}>Keluar</button>
    </>
  );
}

describe('PenyediaAuth', () => {
  it('clears cached account data when logging in or out', async () => {
    apiMasuk.mockResolvedValue({ id: 'admin', nama: 'Admin' });
    apiKeluar.mockResolvedValue(undefined);
    queryClient.setQueryData(['pengumuman'], [{ id: 'rahasia' }]);
    render(<PenyediaAuth><PengalihAkun /></PenyediaAuth>);

    fireEvent.click(screen.getByRole('button', { name: 'Masuk akun lain' }));
    await vi.waitFor(() => expect(queryClient.getQueryData(['pengumuman'])).toBeUndefined());

    queryClient.setQueryData(['pengumuman'], [{ id: 'rahasia' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Keluar' }));
    await vi.waitFor(() => expect(queryClient.getQueryData(['pengumuman'])).toBeUndefined());
  });
});
