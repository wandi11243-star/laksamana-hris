import { describe, expect, it } from 'vitest';
import { nomorInternasional, tautanTelepon, tautanWhatsApp } from './kontak';

describe('kontak', () => {
  it('turns local, +62 and 62 numbers into the same international digits', () => {
    expect(nomorInternasional('0812 3456 7890')).toBe('6281234567890');
    expect(nomorInternasional('+62 812-3456-7890')).toBe('6281234567890');
    expect(nomorInternasional('6281234567890')).toBe('6281234567890');
  });

  it('builds tel and wa.me links', () => {
    expect(tautanTelepon('081234567890')).toBe('tel:+6281234567890');
    expect(tautanWhatsApp('081234567890')).toBe('https://wa.me/6281234567890');
  });

  it('returns null when there is nothing dialable', () => {
    expect(tautanWhatsApp('')).toBeNull();
    expect(tautanTelepon('12')).toBeNull();
  });
});
