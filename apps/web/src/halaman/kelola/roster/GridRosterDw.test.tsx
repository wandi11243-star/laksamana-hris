import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
        baris={data.kru}
        hal={{ halaman: 1, per: 20, ubah: diam, ubahPer: diam }}
        total={data.kru.length}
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

  it('DW di bawah kru dengan tanda DW dan sel garis putus; klik membuka popover, bukan mengubah roster', async () => {
    const diam = tampil([{ ...baris('1', '2099-01-02', '16:00', '23:00'), hadir: 'TELAT' }, baris('2', '2099-01-02', '08:00', '10:00')]);
    expect(screen.getByText(/Pekerja harian · hanya dibaca/)).toBeInTheDocument();
    const sel = screen.getByRole('button', { name: 'Rina, DW, 16:00 sampai 23:00' });
    expect(sel.className).toContain('border-dashed');
    expect(within(sel).getByText('DW')).toBeInTheDocument();
    // Same palette as crew shifts: a 16:00 start takes the siang tint.
    expect(sel.className).toContain('bg-teal-light');
    expect(screen.getAllByRole('link', { name: /Rina/ })[0]!.getAttribute('href')).toBe('/kelola/karyawan/dw/DW1');
    fireEvent.click(sel);
    const popover = await screen.findByRole('dialog', { name: 'Shift DW Rina' });
    expect(within(popover).getByText(/16:00–23:00/)).toBeInTheDocument();
    expect(within(popover).getByText(/Disetujui · Telat/)).toBeInTheDocument();
    expect(within(popover).getByRole('link', { name: 'Buka di Jadwal Parttime' }).getAttribute('href')).toBe('/kelola/dw?tgl=2099-01-02');
    expect(diam).not.toHaveBeenCalled();
  });

  it('baris total per hari: Kru n + DW m', () => {
    tampil([baris('1', '2099-01-02', '16:00', '23:00'), baris('2', '2099-01-02', '08:00', '10:00')]);
    const total = screen.getByRole('row', { name: 'Total per hari' });
    expect(within(total).getByText('Kru 0 + DW 2')).toBeInTheDocument();
    expect(within(total).getAllByText('Kru 0 + DW 0')).toHaveLength(2);
  });

  it('tanpa akses DW (prop kosong) tidak ada baris total maupun bagian DW', () => {
    tampil(undefined);
    expect(screen.queryByText(/Pekerja harian/)).toBeNull();
    expect(screen.queryByRole('row', { name: 'Total per hari' })).toBeNull();
  });

  it('akses DW tanpa shift: total tetap tampil, bagian DW tidak', () => {
    tampil([]);
    expect(screen.queryByText(/Pekerja harian/)).toBeNull();
    expect(screen.getAllByText('Kru 0 + DW 0')).toHaveLength(3);
  });
});
