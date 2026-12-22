import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { formatUang, InputUang } from './isian-uang';

afterEach(cleanup);

function Contoh() {
  const [n, setN] = useState<number | null>(1200000);
  return (
    <>
      <InputUang aria-label="Gaji" value={n} onValueChange={setN} />
      <output>{n === null ? 'kosong' : n}</output>
    </>
  );
}

describe('InputUang', () => {
  it('shows dot separators and hands back a plain number', () => {
    render(<Contoh />);
    const kolom = screen.getByLabelText('Gaji');
    expect(kolom).toHaveValue('1.200.000');
    fireEvent.change(kolom, { target: { value: '1.350.0000' } });
    expect(kolom).toHaveValue('13.500.000');
    expect(screen.getByRole('status')).toHaveTextContent('13500000');
  });

  it('drops letters and signs, and clearing gives null', () => {
    render(<Contoh />);
    const kolom = screen.getByLabelText('Gaji');
    fireEvent.change(kolom, { target: { value: 'Rp -12a' } });
    expect(kolom).toHaveValue('12');
    fireEvent.change(kolom, { target: { value: '' } });
    expect(screen.getByRole('status')).toHaveTextContent('kosong');
  });

  it('formats numbers and numeric strings alike', () => {
    expect(formatUang(25000)).toBe('25.000');
    expect(formatUang('520000')).toBe('520.000');
    expect(formatUang(null)).toBe('');
  });
});
