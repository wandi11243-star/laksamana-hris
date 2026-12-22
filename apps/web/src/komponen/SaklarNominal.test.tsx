import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useSaklarNominal } from './SaklarNominal';

afterEach(cleanup);

function Contoh() {
  const { rp, tombol } = useSaklarNominal('nominal contoh');
  return (
    <p>
      {rp(1500000)} {tombol}
    </p>
  );
}

describe('useSaklarNominal', () => {
  it('hides the amount first, shows it on the eye, and hides it again', () => {
    render(<Contoh />);
    expect(screen.queryByText(/1\.500\.000/)).toBeNull();
    expect(screen.getByText(/Rp••••••/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat nominal contoh' }));
    expect(screen.getByText(/Rp1\.500\.000/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan nominal contoh' }));
    expect(screen.queryByText(/1\.500\.000/)).toBeNull();
  });
});
