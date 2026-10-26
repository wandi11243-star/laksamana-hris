import { describe, expect, it } from 'vitest';
import { buatPola } from './pola';

describe('buatPola', () => {
  it('membentuk siklus 5/2 mulai pada tanggal pilihan', () => {
    const hari = Array.from({ length: 9 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`);
    const hasil = buatPola(['u1'], hari, 5, 2, 'PAGI', 'OFF', hari[2]!, 0);
    expect(hasil.map((s) => s.nilai.t)).toEqual(['PAGI', 'PAGI', 'PAGI', 'PAGI', 'PAGI', 'OFF', 'OFF']);
    expect(hasil[0]?.d).toBe('2026-10-03');
  });
});
