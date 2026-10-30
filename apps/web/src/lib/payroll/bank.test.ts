import { describe, expect, it } from 'vitest';
import { eksporBank, namaFileBank } from './bank';

describe('ekspor bank', () => {
  it('bank csv satu baris per kru', () => {
    const csv = eksporBank([{ nama: 'Kru Dummy', rekening: '123', nominal: 3000000, bank: 'BCA' }]);
    expect(csv).toMatch(/Kru Dummy/);
  });

  it('nama berkas ikut formatFileBank (I5)', () => {
    expect(namaFileBank('2026-10', true)).toBe('gaji-2026-10.csv');
    expect(namaFileBank('2026-10', false, 'xlsx')).toBe('gaji-2026-10-draft.xlsx');
    expect(namaFileBank('2026-10', true, 'xlsx')).toBe('gaji-2026-10.xlsx');
  });
});
