import { describe, expect, it } from 'vitest';
import { formatMB } from './format';

describe('formatMB', () => {
  it('memakai koma Indonesia satu desimal', () => {
    expect(formatMB(24_390_949)).toBe('24,4 MB');
    expect(formatMB(12_300_000)).toBe('12,3 MB');
    expect(formatMB(0)).toBe('0,0 MB');
  });
});
