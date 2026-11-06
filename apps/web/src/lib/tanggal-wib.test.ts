import { describe, expect, it } from 'vitest';
import { labelTanggalPanjang, mulaiBerlakuPerubahan } from './tanggal-wib';

describe('labelTanggalPanjang', () => {
  it('menulis tanggal dengan nama bulan Indonesia tanpa nol di depan', () => {
    expect(labelTanggalPanjang('2026-10-22')).toBe('22 Oktober 2026');
    expect(labelTanggalPanjang('2027-03-01')).toBe('1 Maret 2027');
  });

  it('mengembalikan teks apa adanya bila bukan tanggal', () => {
    expect(labelTanggalPanjang('')).toBe('');
    expect(labelTanggalPanjang('2026-10')).toBe('2026-10');
  });
});

describe('mulaiBerlakuPerubahan', () => {
  it('tanpa tanggal berlaku mulai tanggal 1 bulannya', () => {
    expect(mulaiBerlakuPerubahan('2026-10', null, 'prorata')).toBe('2026-10-01');
    expect(mulaiBerlakuPerubahan('2026-10', null, 'bulan_berikutnya')).toBe('2026-10-01');
  });

  it('prorata berlaku pada tanggalnya', () => {
    expect(mulaiBerlakuPerubahan('2026-10', '2026-10-22', 'prorata')).toBe('2026-10-22');
  });

  it('bulan_berikutnya menunda tanggal tengah bulan ke tanggal 1 bulan berikutnya, tanggal 1 tetap', () => {
    expect(mulaiBerlakuPerubahan('2026-10', '2026-10-22', 'bulan_berikutnya')).toBe('2026-11-01');
    expect(mulaiBerlakuPerubahan('2026-12', '2026-12-15', 'bulan_berikutnya')).toBe('2027-01-01');
    expect(mulaiBerlakuPerubahan('2026-10', '2026-10-01', 'bulan_berikutnya')).toBe('2026-10-01');
  });
});
