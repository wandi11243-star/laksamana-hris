import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DwJadwalRow, RosterBulan } from '@laksamana/api';
import { GridRoster } from './GridRoster';

const data = {
  bulan: '2099-01', divisi: 'bar', hari: ['2099-01-01', '2099-01-02', '2099-01-03'],
  kru: [{ user_id: 'u1', nama: 'Kru Bar', jabatan: 'Bartender' }], sel: [], shift: [], aturan: {}, bolehDivisi: null,
} as unknown as RosterBulan;

const baris = (id: string, tgl: string, m: string, s: string): DwJadwalRow => ({ id, dwId: 'DW1', nama: 'Rina', divisi: 'bar', posisi: 'Bar Helper', tgl, m, s });

function tampil(dw?: DwJadwalRow[]) {
  const diam = vi.fn();
  render(
    <MemoryRouter>
      <GridRoster
        data={data}
        dw={dw}
        visibleDays={data.hari}
        editable
        multiSelect={false}
        selected={new Set()}
        staged={new Map()}
        keyOf={(u, d) => `${u}|${d}`}
        effective={() => undefined}
        label={(u, d) => `${u} ${d}`}
        locked={() => false}
        onCellClick={diam}
        onPointerDown={diam}
        onPointerEnter={diam}
        onPointerUp={diam}
        onCellKeyDown={diam}
        onDragDrop={diam}
        onPaletteDrop={diam}
      />
    </MemoryRouter>,
  );
  return diam;
}

describe('GridRoster dengan DW', () => {
  afterEach(cleanup);

  it('DW ditampilkan di bawah kru dengan lencana DW, hanya dibaca, dan menaut ke profil DW', () => {
    const diam = tampil([baris('1', '2099-01-02', '16:00', '23:00'), baris('2', '2099-01-02', '08:00', '10:00')]);
    expect(screen.getByText(/Pekerja harian \(DW\)/)).toBeInTheDocument();
    const tautan = screen.getAllByRole('link', { name: /Rina, DW, 16:00 sampai 23:00 dan 08:00 sampai 10:00/ });
    expect(tautan[0]!.getAttribute('href')).toBe('/kelola/karyawan/dw/DW1');
    expect(within(screen.getAllByRole('row').find((r) => r.textContent?.includes('Rina'))!).getAllByText('DW').length).toBeGreaterThan(0);
    expect(diam).not.toHaveBeenCalled();
  });

  it('tanpa DW tidak ada bagian tambahan', () => {
    tampil([]);
    expect(screen.queryByText(/Pekerja harian/)).toBeNull();
    tampil(undefined);
    expect(screen.queryByText(/Pekerja harian/)).toBeNull();
  });
});
