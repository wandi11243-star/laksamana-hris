import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusPemenuhan } from './PermintaanTenaga';

describe('StatusPemenuhan', () => {
  afterEach(cleanup);

  it('menampilkan label dan hitungan pemenuhan yang disediakan API', () => {
    render(<StatusPemenuhan nilai={{ label: 'TERISI', terisi: 2, jumlah: 4, mulai_kerja: null }} />);
    expect(screen.getByText('Terisi 2 dari 4')).toBeTruthy();
  });
  it('menampilkan tanggal mulai kerja tanpa nama', () => {
    render(<StatusPemenuhan nilai={{ label: 'TERISI', terisi: 2, jumlah: 4, mulai_kerja: '2026-11-17' }} />);
    expect(screen.getByText('Terisi 2 dari 4 · Mulai kerja 17 Nov')).toBeInTheDocument();
  });
});
