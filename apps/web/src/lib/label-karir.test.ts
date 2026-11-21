import { describe, expect, it } from 'vitest';
import { labelAsalKarir, labelKesiapanKarir, labelPengalamanKarir } from '@laksamana/api';

describe('label karir', () => {
  it('menerjemahkan kode formulir dan mempertahankan nilai yang tidak dikenal', () => {
    expect(labelPengalamanKarir('BELUM')).toBe('Belum pernah');
    expect(labelPengalamanKarir('KODE_BARU')).toBe('KODE_BARU');
    expect(labelKesiapanKarir('DUA_MINGGU')).toBe('Dalam 2 minggu');
    expect(labelKesiapanKarir('KODE_BARU')).toBe('KODE_BARU');
  });

  it('menamai sumber langsung', () => {
    expect(labelAsalKarir('langsung')).toBe('Langsung');
  });
});
