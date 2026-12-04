import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Input } from './input';
import { Label } from './label';

function Isian({ jenis, awal, wajib = false, min }: { jenis: 'date' | 'month' | 'time'; awal: string; wajib?: boolean; min?: string }) {
  const [nilai, setNilai] = useState(awal);
  return (
    <>
      <Label>
        Waktu
        <Input type={jenis} value={nilai} min={min} required={wajib} onChange={(e) => setNilai(e.target.value)} />
      </Label>
      <output>{nilai}</output>
    </>
  );
}

const hasil = () => document.querySelector('output')?.textContent;

describe('isian tanggal, bulan, dan jam', () => {
  afterEach(cleanup);

  it('tanggal dipilih dari kalender dan nilainya tetap YYYY-MM-DD', () => {
    render(<Isian jenis="date" awal="2026-12-04" />);
    const tombol = screen.getByRole('button', { name: 'Jumat, 4 Desember 2026' });
    // The label still names the native field, so forms and tests are unchanged.
    expect((screen.getByLabelText('Waktu') as HTMLInputElement).value).toBe('2026-12-04');
    fireEvent.click(tombol);
    fireEvent.click(screen.getByRole('button', { name: /17 Desember 2026/ }));
    expect(hasil()).toBe('2026-12-17');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('tanggal sebelum batas awal tidak bisa dipilih', () => {
    render(<Isian jenis="date" awal="2026-12-10" min="2026-12-08" />);
    fireEvent.click(screen.getByRole('button', { name: 'Kamis, 10 Desember 2026' }));
    fireEvent.click(screen.getByRole('button', { name: /, 3 Desember 2026/ }));
    expect(hasil()).toBe('2026-12-10');
  });

  it('tombol × mengosongkan, kecuali isian wajib', () => {
    render(<Isian jenis="date" awal="2026-12-04" />);
    fireEvent.click(screen.getByRole('button', { name: 'Kosongkan tanggal' }));
    expect(hasil()).toBe('');
    expect(screen.getByRole('button', { name: 'Pilih tanggal' })).toBeTruthy();
    cleanup();
    render(<Isian jenis="date" awal="2026-12-04" wajib />);
    expect(screen.queryByRole('button', { name: 'Kosongkan tanggal' })).toBeNull();
  });

  it('bulan dipilih dari kisi dua belas bulan dengan pindah tahun', () => {
    render(<Isian jenis="month" awal="2026-12" />);
    expect(screen.queryByRole('button', { name: 'Kosongkan bulan' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Desember 2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tahun berikutnya' }));
    fireEvent.click(screen.getByRole('button', { name: 'Maret 2027' }));
    expect(hasil()).toBe('2027-03');
  });

  it('jam dipilih per kolom atau diketik', () => {
    render(<Isian jenis="time" awal="" />);
    fireEvent.click(screen.getByRole('button', { name: '--:--' }));
    fireEvent.click(screen.getByRole('button', { name: 'Jam 14' }));
    fireEvent.click(screen.getByRole('button', { name: 'Menit 30' }));
    expect(hasil()).toBe('14:30');
    fireEvent.click(screen.getByRole('button', { name: '14:30' }));
    const ketik = screen.getByRole('textbox', { name: 'Ketik jam' });
    fireEvent.change(ketik, { target: { value: '0705' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pakai jam ini' }));
    expect(hasil()).toBe('07:05');
  });
});
