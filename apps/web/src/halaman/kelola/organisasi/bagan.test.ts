import { describe, expect, it } from 'vitest';
import type { NodeStruktur } from '@laksamana/api';
import { alasanTolak, sorotan, tataLetak, turunan } from './bagan';

const n = (user_id: string, atasan_user_id: string | null, extra: Partial<NodeStruktur> = {}): NodeStruktur => ({
  user_id, nama: user_id.toUpperCase(), jabatan: 'Staf', level_urutan: 1, divisi_id: 1, divisi: 'Bar',
  atasan_user_id, atasan_otomatis: false, ...extra,
});

// Manajer -> Kepala Bar -> (Kru A, Kru B); Kepala Kitchen -> Kru C
const semua = [
  n('mo', null, { level_urutan: 5, divisi_id: 9, divisi: 'Kantor' }),
  n('kb', 'mo', { level_urutan: 4 }),
  n('ka', 'kb', { jabatan: 'Bartender', atasan_otomatis: true }),
  n('kbb', 'kb', { jabatan: 'Bartender' }),
  n('kk', 'mo', { level_urutan: 4, divisi_id: 2, divisi: 'Kitchen' }),
  n('kc', 'kk', { divisi_id: 2, divisi: 'Kitchen', jabatan: 'Cook' }),
];

describe('tataLetak', () => {
  it('menyusun atasan di atas bawahannya dengan satu garis per relasi', () => {
    const { simpul, garis } = tataLetak(semua, new Set());
    const y = (id: string) => simpul.find((s) => s.id === id)!.y;
    expect(simpul).toHaveLength(6);
    expect(garis).toHaveLength(5);
    expect(y('mo')).toBeLessThan(y('kb'));
    expect(y('kb')).toBeLessThan(y('ka'));
    expect(simpul.find((s) => s.id === 'kb')!.jumlahBawahan).toBe(2);
  });

  it('cabang terlipat keluar dari tata letak, jumlahnya tetap', () => {
    const { simpul, garis } = tataLetak(semua, new Set(['kb']));
    expect(simpul.map((s) => s.id).sort()).toEqual(['kb', 'kc', 'kk', 'mo']);
    expect(garis.some((g) => g.dari === 'kb')).toBe(false);
    expect(simpul.find((s) => s.id === 'kb')!.jumlahBawahan).toBe(2);
  });
});

describe('aturan seret', () => {
  it('menolak diri sendiri, bawahannya sendiri, dan atasan yang sama', () => {
    expect(alasanTolak(semua, 'kb', 'kb')).toMatch(/diri sendiri/);
    expect(alasanTolak(semua, 'kb', 'ka')).toBe('Tidak bisa memilih KA karena berada di bawah KB.');
    expect(alasanTolak(semua, 'mo', 'kc')).toMatch(/berada di bawah MO/);
    expect(alasanTolak(semua, 'ka', 'kb')).toMatch(/sudah menjadi atasannya/);
    expect(alasanTolak(semua, 'ka', 'tidak-ada')).toMatch(/tidak aktif/);
  });

  it('mengizinkan pindah ke cabang lain', () => {
    expect(alasanTolak(semua, 'ka', 'kk')).toBeNull();
    expect(alasanTolak(semua, 'kc', 'kb')).toBeNull();
  });

  it('turunan mengikuti seluruh cabang', () => {
    expect([...turunan(semua, 'mo')].sort()).toEqual(['ka', 'kb', 'kbb', 'kc', 'kk']);
    expect(turunan(semua, 'ka').size).toBe(0);
  });
});

describe('sorotan', () => {
  it('menyorot satu divisi atau satu jabatan', () => {
    expect([...sorotan(semua, { divisiId: 2 })!].sort()).toEqual(['kc', 'kk']);
    expect([...sorotan(semua, { jabatan: 'Bartender' })!].sort()).toEqual(['ka', 'kbb']);
    expect(sorotan(semua, {})).toBeNull();
  });
});
