import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LamaranBaris, TahapLamaran } from '@laksamana/api';
import type { TahapPapan } from './PapanLamaran';
import { PindahTahap } from './PindahTahap';

function tampil(tahap: TahapLamaran, ke: TahapPapan, sibuk = false) {
  const rencana = { lamaran: { id: 'l1', nama: 'Gita Contoh', tahap } as LamaranBaris, ke };
  const f = { tutup: vi.fn(), pindahkan: vi.fn(), jalankan: vi.fn() };
  render(<PindahTahap rencana={rencana} sibuk={sibuk} {...f} />);
  return { ...f, rencana };
}

afterEach(cleanup);

describe('PindahTahap', () => {
  it('saves nothing until confirmed', () => {
    const f = tampil('BARU', 'DISARING');
    expect(screen.getByRole('dialog', { name: 'Pindahkan ke Disaring?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(f.tutup).toHaveBeenCalledOnce();
    expect(f.pindahkan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan' }));
    expect(f.pindahkan).toHaveBeenCalledWith(f.rencana);
  });

  it.each([
    ['DISARING', 'INTERVIEW', 'Atur jadwal wawancara', 'PANGGIL'],
    ['INTERVIEW', 'DITAWARI', 'Buat penawaran', 'TAWARKAN'],
    ['DITAWARI', 'DITERIMA', 'Catat jawaban kandidat', 'CATAT_JAWABAN'],
  ] as const)('%s to %s offers its form next to a plain move', (dari, ke, tombol, langkah) => {
    const f = tampil(dari, ke);
    fireEvent.click(screen.getByRole('button', { name: tombol }));
    expect(f.jalankan).toHaveBeenCalledWith(f.rencana, langkah);
    fireEvent.click(screen.getByRole('button', { name: 'Pindahkan saja' }));
    expect(f.pindahkan).toHaveBeenCalledWith(f.rencana);
  });

  it('warns when accepting someone who was never offered the job', () => {
    tampil('DISARING', 'DITERIMA');
    expect(screen.getByText(/belum sampai tahap Ditawari/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Catat jawaban kandidat' })).toBeNull();
  });
});
