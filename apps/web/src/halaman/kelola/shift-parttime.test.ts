import { describe, expect, it } from 'vitest';
import { bacaShiftParttime, galatShiftParttime, jamShiftParttime, MAKS_SHIFT_PARTTIME } from './shift-parttime';

const pagi = { n: 'Pagi', m: '08:00', s: '16:00' };

describe('bacaShiftParttime', () => {
  it('keeps well-formed rows and drops the rest', () => {
    expect(bacaShiftParttime([pagi, { n: 'x' }, null, 7, { n: 1, m: 'a', s: 'b' }])).toEqual([pagi]);
    expect(bacaShiftParttime(undefined)).toEqual([]);
    expect(bacaShiftParttime({})).toEqual([]);
  });
});

describe('galatShiftParttime', () => {
  it('accepts a good shift, including one past midnight', () => {
    expect(galatShiftParttime([], { n: 'Malam', m: '20:00', s: '02:00' }, -1)).toBe('');
  });

  it('names what is wrong', () => {
    expect(galatShiftParttime([], { n: ' ', m: '08:00', s: '16:00' }, -1)).toMatch(/nama/);
    expect(galatShiftParttime([], { n: 'A', m: '', s: '16:00' }, -1)).toMatch(/jam/i);
    expect(galatShiftParttime([], { n: 'A', m: '8:00', s: '16:00' }, -1)).toMatch(/jam/i);
    expect(galatShiftParttime([], { n: 'A', m: '10:00', s: '10:00' }, -1)).toMatch(/sama/);
    expect(galatShiftParttime([], { n: 'x'.repeat(21), m: '10:00', s: '12:00' }, -1)).toMatch(/20 huruf/);
  });

  it('refuses a duplicate name except for the row being edited', () => {
    expect(galatShiftParttime([pagi], { n: 'pagi', m: '09:00', s: '17:00' }, -1)).toMatch(/Sudah ada/);
    expect(galatShiftParttime([pagi], { n: 'Pagi', m: '09:00', s: '17:00' }, 0)).toBe('');
  });

  it('caps the list', () => {
    const penuh = Array.from({ length: MAKS_SHIFT_PARTTIME }, (_, i) => ({ n: `S${i}`, m: '08:00', s: '16:00' }));
    expect(galatShiftParttime(penuh, { n: 'Baru', m: '08:00', s: '16:00' }, -1)).toMatch(/Paling banyak/);
  });
});

describe('jamShiftParttime', () => {
  it('formats hours and flags an overnight shift', () => {
    expect(jamShiftParttime(pagi)).toBe('08.00–16.00');
    expect(jamShiftParttime({ n: 'Malam', m: '20:00', s: '02:00' })).toBe('20.00–02.00 (lewat tengah malam)');
  });
});
