import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Shift } from '@laksamana/api';
import { EditorSelRoster } from './EditorSelRoster';

const shifts = [
  { kode: 'P', nama: 'PAGI', warna: '', mulai: '07:00', selesai: '15:00', blok: [], libur: false, divisi: [], aktif: true, urutan: 1, terkunci: false },
  { kode: 'OFF', nama: 'OFF', warna: '', mulai: '', selesai: '', blok: [], libur: true, divisi: [], aktif: true, urutan: 2, terkunci: false },
] as Shift[];

describe('EditorSelRoster', () => {
  it('shows shift radio cards, move actions, note, and collapsed time overrides', async () => {
    render(<EditorSelRoster
      terbuka banyak={0} shift={shifts} shiftKode="P" setShiftKode={vi.fn()}
      jamMulai="" setJamMulai={vi.fn()} jamSelesai="" setJamSelesai={vi.fn()}
      catatan="" setCatatan={vi.fn()} berblok={false} salah=""
      cegah={{ mintaTutup: vi.fn(), tanya: false, lanjut: vi.fn(), buang: vi.fn() }}
      terapkan={vi.fn()} kosongkan={vi.fn()} mulaiPindah={vi.fn()} mulaiTukar={vi.fn()}
    />);
    expect(await screen.findByRole('radio', { name: /PAGI/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /OFF/ })).toBeTruthy();
    expect(screen.getByText('Ubah jam (opsional)').closest('details')?.open).toBe(false);
    expect(screen.getByRole('button', { name: 'Pindah' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tukar dengan…' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Simpan' })).toBeTruthy();
    expect(screen.getByText('Catatan')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tutup editor' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Kosongkan' }).className).toContain('min-h-11');
    expect(screen.getByRole('radio', { name: /PAGI/ }).parentElement?.className).toContain('focus-within:ring-2');
  });
});
