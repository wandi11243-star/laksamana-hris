import { describe, expect, it } from 'vitest';
import { warnaShift } from './warna-shift';

describe('warnaShift', () => {
  it('maps known shift kinds consistently and libur neutrally', () => {
    expect(warnaShift('P')).toEqual(warnaShift('PAGI'));
    expect(warnaShift('OFF')).toEqual(warnaShift('Libur', true));
    expect(warnaShift('SIANG')).not.toEqual(warnaShift('MALAM'));
  });
  it('uses stable fallback colors', () => { expect(warnaShift('XTRA')).toEqual(warnaShift('XTRA')); });
});
