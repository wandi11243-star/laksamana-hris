import { describe, expect, it } from 'vitest';
import { formatHpIndonesia } from './format-hp';

describe('formatHpIndonesia', () => {
  it('formats nomor Indonesia dengan kode negara', () => {
    expect(formatHpIndonesia('+6281277881020')).toBe('0812 7788 1020');
  });

  it('mempertahankan nomor lokal dan menata spasi', () => {
    expect(formatHpIndonesia('081277881020')).toBe('0812 7788 1020');
  });
});
