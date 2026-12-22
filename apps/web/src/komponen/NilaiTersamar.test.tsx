import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NilaiTersamar } from './NilaiTersamar';

afterEach(cleanup);

describe('NilaiTersamar', () => {
  it('fetches only on demand, shows the value, then hides it again', async () => {
    const buka = vi.fn().mockResolvedValue('081234567890');
    render(<NilaiTersamar label="nomor HP" samar="0812 •••• 7890" buka={buka} />);
    expect(buka).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Lihat nomor HP' }));
    expect(await screen.findByText('081234567890')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan nomor HP' }));
    expect(screen.getByText('0812 •••• 7890')).toBeInTheDocument();
  });

  it('says so when the value cannot be opened', async () => {
    render(<NilaiTersamar label="nomor HP" samar="****" buka={() => Promise.reject(new Error('x'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lihat nomor HP' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Belum bisa dibuka.');
  });
});
