import { describe, expect, it } from 'vitest';
import type { NodeStruktur } from '@laksamana/api';
import { alasanTolak, cabangAwalTerlipat, ID_AKAR_VIRTUAL, LEBAR_KARTU, sorotan, tataLetak, turunan } from './bagan';
import { saringDivisi } from '../pohon';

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
    // Stacked leaves share one line per column, on the top card.
    expect(garis).toHaveLength(4);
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

  it('menumpuk 12 bawahan daun dalam dua kolom', () => {
    const orang = [n('kepala', null), ...Array.from({ length: 12 }, (_, i) => n(`staf${i}`, 'kepala'))];
    const { simpul } = tataLetak(orang, new Set());
    const xs = simpul.filter((s) => s.id.startsWith('staf')).map((s) => s.x);
    expect(Math.max(...xs) - Math.min(...xs) + LEBAR_KARTU).toBeLessThanOrEqual(3 * LEBAR_KARTU);
  });

  it('sedikit bawahan daun sejajar dengan rekan yang punya bawahan, satu divisi berdampingan', () => {
    const orang = [
      n('dir', null, { divisi: 'Office' }),
      n('mella', 'dir', { divisi: 'Floor', jabatan: 'Senior Captain' }),
      n('w1', 'mella', { divisi: 'Floor' }),
      n('aditya', 'dir', { divisi: 'Kitchen' }),
      n('k1', 'aditya', { divisi: 'Kitchen' }),
      n('rizki', 'dir', { divisi: 'Floor', jabatan: 'Senior Captain' }),
      n('ayu', 'dir', { divisi: 'Cleaning' }),
    ];
    const { simpul } = tataLetak(orang, new Set());
    const di = (id: string) => simpul.find((s) => s.id === id)!;
    // Same row as Mella, not in a separate block.
    expect(di('rizki').y).toBe(di('mella').y);
    expect(di('ayu').y).toBe(di('mella').y);
    // Floor people stand next to each other: nobody of another Divisi between them.
    const baris = simpul.filter((s) => s.y === di('mella').y).sort((a, b) => a.x - b.x).map((s) => s.id);
    expect(Math.abs(baris.indexOf('rizki') - baris.indexOf('mella'))).toBe(1);
  });

  it('menambah akar virtual hanya untuk banyak akar dan menolak drop ke sana', () => {
    expect(tataLetak([n('a', null)], new Set()).simpul.some((s) => s.id === ID_AKAR_VIRTUAL)).toBe(false);
    const banyakAkar = [n('a', null), n('b', null)];
    expect(tataLetak(banyakAkar, new Set()).simpul.some((s) => s.id === ID_AKAR_VIRTUAL)).toBe(true);
    expect(alasanTolak(banyakAkar, 'a', ID_AKAR_VIRTUAL)).toBe('Pilih orang sebagai atasan.');
  });

  it('satu garis per relasi, termasuk dari akar virtual', () => {
    const { garis } = tataLetak(semua.concat(n('solo', null)), new Set());
    expect(new Set(garis.map((g) => g.id)).size).toBe(garis.length);
    expect(garis.filter((g) => g.dari === ID_AKAR_VIRTUAL).map((g) => g.ke).sort()).toEqual(['mo', 'solo']);
  });

  it('melipat awal atasan dengan lebih dari delapan bawahan langsung', () => {
    const orang = [n('kepala', null), ...Array.from({ length: 9 }, (_, i) => n(`staf${i}`, 'kepala'))];
    expect(cabangAwalTerlipat(orang).has('kepala')).toBe(true);
  });

  it('Divisi mempertahankan rantai atasannya', () => {
    expect([...saringDivisi(semua, '2')].sort()).toEqual(['kc', 'kk', 'mo']);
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

describe('kepala setara', () => {
  it('anggota otomatis menggantung di satu kartu tim yang terhubung ke semua kepala', () => {
    const orang = [
      n('dir', null, { divisi_id: 9, divisi: 'Office' }),
      n('mella', 'dir', { kepala: true }),
      n('rizki', 'dir', { kepala: true }),
      n('w1', 'mella', { atasan_otomatis: true }),
      n('w2', 'mella', { atasan_otomatis: true }),
    ];
    const { simpul, garis } = tataLetak(orang, new Set(['mella']));
    const keTim = garis.filter((g) => g.ke === '__tim:1').map((g) => g.dari).sort();
    expect(keTim).toEqual(['mella', 'rizki']);
    expect(garis.filter((g) => g.dari === '__tim:1')).toHaveLength(1);
    const y = (id: string) => simpul.find((s) => s.id === id)!.y;
    expect(y('mella')).toBe(y('rizki'));
  });
});

describe('tumpukan tinggi', () => {
  it('tidak mendorong baris di bawahnya', () => {
    const orang = [
      n('dir', null),
      n('kepala', 'dir', { kepala: true, divisi_id: 2, divisi: 'Kitchen' }),
      n('kru', 'kepala', { divisi_id: 2, divisi: 'Kitchen' }),
      ...Array.from({ length: 12 }, (_, i) => n(`o${i}`, 'dir')),
    ];
    const { simpul } = tataLetak(orang, new Set());
    const y = (id: string) => simpul.find((s) => s.id === id)!.y;
    expect(y('kru') - y('kepala')).toBeLessThan(200);
  });
});
