import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusPemenuhan } from './PermintaanTenaga';

describe('StatusPemenuhan', () => {
  afterEach(cleanup);

  it('menampilkan label dan hitungan pemenuhan yang disediakan API', () => {
    render(<StatusPemenuhan nilai={{ label: 'TERISI', terisi: 2, jumlah: 4 }} />);
    expect(screen.getByText('Terisi 2 dari 4')).toBeTruthy();
  });
});
