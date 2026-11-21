import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KisiKetersediaan } from './KisiKetersediaan';

describe('KisiKetersediaan', () => {
  it('menampilkan slot terpilih sebagai informasi baca-saja', () => {
    render(<KisiKetersediaan slot={['SEN_PAGI', 'SAB_MALAM']} />);
    expect(screen.getByLabelText('Senin, pagi: tersedia')).toBeTruthy();
    expect(screen.getByLabelText('Sabtu, malam: tersedia')).toBeTruthy();
    expect(screen.getByLabelText('Selasa, pagi: tidak tersedia')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
