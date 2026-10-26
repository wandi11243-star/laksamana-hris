import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AlurPengajuan } from './AlurPengajuan';

describe('AlurPengajuan', () => {
  it('panah kembali mengembalikan langkah sebelumnya dan dari langkah pertama memanggil beranda', () => {
    const kembali = vi.fn();
    const keLangkah = vi.fn();
    const { rerender } = render(
      <AlurPengajuan judul="Cuti" kembali={kembali} langkah={1} keLangkah={keLangkah} lanjut={() => keLangkah(2)}>
        <p>Form tanggal</p>
      </AlurPengajuan>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
    expect(keLangkah).toHaveBeenCalledWith(2);
    rerender(
      <AlurPengajuan judul="Cuti" kembali={kembali} langkah={2} keLangkah={keLangkah}>
        <p>Form detail</p>
      </AlurPengajuan>,
    );
    expect(screen.getByRole('button', { name: 'Detail' })).toHaveAttribute('aria-current', 'step');
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(keLangkah).toHaveBeenCalledWith(1);
    rerender(
      <AlurPengajuan judul="Cuti" kembali={kembali} langkah={1} keLangkah={keLangkah}>
        <p>Form tanggal</p>
      </AlurPengajuan>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(kembali).toHaveBeenCalledOnce();
  });
});
