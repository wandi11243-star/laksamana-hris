import { describe, expect, it } from 'vitest';
import { rencanaSalin, tanggalSumber } from './salin';

const shift = (t: string) => ({ t, m: '', s: '', n: '' });

describe('salin roster', () => {
  it('memilih tanggal sumber 28 atau 35 hari sebelumnya agar hari sama lintas bulan', () => {
    expect(tanggalSumber('2026-10-01', '2026-09', true)).toBe('2026-09-03');
    expect(tanggalSumber('2026-10-31', '2026-09', true)).toBe('2026-09-26');
    expect(tanggalSumber('2026-03-01', '2026-02', true)).toBe('2026-02-01');
    expect(tanggalSumber('2026-05-31', '2026-04', true)).toBe('2026-04-26');
    expect(tanggalSumber('2026-02-28', '2026-01', true)).toBe('2026-01-31');
    expect(tanggalSumber('2026-10-31', '2026-09', false)).toBe('');
  });

  it('melewati cuti, menjaga sel terisi secara default, dan menyalin sel kosong', () => {
    const rencana = rencanaSalin(
      [
        { u: 'u1', d: '2026-09-03', nilai: shift('PAGI') },
        { u: 'u1', d: '2026-09-05', nilai: shift('PAGI') },
      ],
      [
        { u: 'u1', d: '2026-10-01' },
        { u: 'u1', d: '2026-10-02', nilai: shift('CUTI') },
        { u: 'u1', d: '2026-10-03', nilai: shift('MALAM') },
      ],
      '2026-09', { timpa: false, hariKerja: true },
    );
    expect(rencana.isi).toHaveLength(1);
    expect(rencana.cuti).toBe(1);
    expect(rencana.timpa).toBe(0);
    const ditimpa = rencanaSalin(
      [
        { u: 'u1', d: '2026-09-03', nilai: shift('PAGI') },
        { u: 'u1', d: '2026-09-05', nilai: shift('PAGI') },
      ],
      [{ u: 'u1', d: '2026-10-03', nilai: shift('MALAM') }],
      '2026-09', { timpa: true, hariKerja: true },
    );
    expect(ditimpa).toEqual({ isi: [{ u: 'u1', d: '2026-10-03', nilai: shift('PAGI') }], timpa: 1, cuti: 0 });
  });
});
