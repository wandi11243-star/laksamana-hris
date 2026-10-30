import { describe, expect, it } from 'vitest';
import { eksporBank } from './bank';

describe('ekspor bank', () => {
  it('bank csv satu baris per kru', () => {
    const csv = eksporBank([{ nama: 'Kru Dummy', rekening: '123', nominal: 3000000, bank: 'BCA' }]);
    expect(csv).toMatch(/Kru Dummy/);
  });
});
