import { describe, expect, it } from 'vitest';
import { targetPeringatan } from './peringatan';

describe('targetPeringatan', () => {
  const kru = [{ user_id: 'ayu-1', nama: 'Ayu' }];
  it('extracts a crew and ISO date', () => {
    expect(targetPeringatan('Ayu · jadwal bermasalah 2026-12-12', kru, '2026-12')).toEqual({ userId: 'ayu-1', tanggal: '2026-12-12' });
  });
  it('extracts Indonesian month dates and leaves division warnings unlinked', () => {
    expect(targetPeringatan('Ayu kekurangan staf pada 12 Des 2026', kru, '2026-12')).toEqual({ userId: 'ayu-1', tanggal: '2026-12-12' });
    expect(targetPeringatan('Divisi Bar kekurangan staf', kru, '2026-12')).toBeNull();
  });
});
