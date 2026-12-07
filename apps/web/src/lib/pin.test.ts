import { describe, expect, it } from 'vitest';
import { alasanPinDitolak, pesanGantiPin } from './pin';

describe('alasanPinDitolak', () => {
  it('refuses the default, repeated digits, runs and common patterns', () => {
    expect(alasanPinDitolak('1111')).toMatch(/bawaan/);
    expect(alasanPinDitolak('0000')).toMatch(/sama semua/);
    expect(alasanPinDitolak('1234')).toMatch(/berurutan/);
    expect(alasanPinDitolak('9876')).toMatch(/berurutan/);
    expect(alasanPinDitolak('2580')).toMatch(/mudah ditebak/);
  });

  it('refuses a bad shape', () => {
    expect(alasanPinDitolak('12')).toMatch(/4 sampai 8/);
    expect(alasanPinDitolak('12a456')).toMatch(/4 sampai 8/);
    expect(alasanPinDitolak('123456789')).toMatch(/4 sampai 8/);
  });

  it('accepts a PIN that is not weak', () => {
    expect(alasanPinDitolak('4829')).toBe('');
    expect(alasanPinDitolak('730416')).toBe('');
  });
});

describe('pesanGantiPin', () => {
  it('knows the server codes', () => {
    expect(pesanGantiPin('invalid_credentials')).toBe('PIN lama salah.');
    expect(pesanGantiPin('weak_pin')).toMatch(/mudah ditebak/);
    expect(pesanGantiPin('lainnya')).toBeNull();
  });
});
