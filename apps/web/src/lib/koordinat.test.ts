import { describe, expect, it } from 'vitest';
import { uraiKoordinat } from './koordinat';

describe('uraiKoordinat', () => {
  it('membaca q= dari tautan Maps', () => {
    expect(uraiKoordinat('https://maps.google.com/?q=-6.2146,106.8451')).toEqual({ lat: -6.2146, lng: 106.8451 });
  });

  it('membaca @lat,lng beserta zoom', () => {
    expect(uraiKoordinat('https://www.google.com/maps/@-6.2146,106.8451,15z')).toEqual({ lat: -6.2146, lng: 106.8451 });
  });

  it('membaca ll=', () => {
    expect(uraiKoordinat('https://maps.google.com/?ll=-6.2,106.8&z=15')).toEqual({ lat: -6.2, lng: 106.8 });
  });

  it('membaca koordinat polos dengan spasi', () => {
    expect(uraiKoordinat('  -6.2146, 106.8451  ')).toEqual({ lat: -6.2146, lng: 106.8451 });
  });

  it('menolak teks, kosong, dan di luar rentang', () => {
    expect(uraiKoordinat('bogor')).toBeNull();
    expect(uraiKoordinat('')).toBeNull();
    expect(uraiKoordinat('91, 0')).toBeNull();
    expect(uraiKoordinat('0, 181')).toBeNull();
    expect(uraiKoordinat('q=abc')).toBeNull();
  });
});
