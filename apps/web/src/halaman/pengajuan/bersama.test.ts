import { describe, expect, it } from 'vitest';
import { teksPemutus } from './bersama';

describe('teksPemutus', () => {
  it('menyebut satu atau dua kepala divisi', () => {
    expect(teksPemutus({ divisi: { id: 'd1', nama: 'Bar' }, kepala: [{ user_id: 'u1', nama: 'Rina' }], hr_pengganti: false }))
      .toBe('Diajukan ke Rina · Kepala Bar');
    expect(teksPemutus({ divisi: { id: 'd1', nama: 'Bar' }, kepala: [{ user_id: 'u1', nama: 'Rina' }, { user_id: 'u2', nama: 'Budi' }], hr_pengganti: false }))
      .toBe('Diajukan ke Rina atau Budi · Kepala Bar');
  });

  it('menggunakan HR atau fallback saat data kepala tidak tersedia', () => {
    expect(teksPemutus({ divisi: null, kepala: [], hr_pengganti: true })).toBe('Diputus oleh HR');
    expect(teksPemutus(undefined)).toBe('Kepala Divisi Anda, atau HR bila belum ada kepala');
  });
});
