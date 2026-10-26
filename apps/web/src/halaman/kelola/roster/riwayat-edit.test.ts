import { describe, expect, it } from 'vitest';
import { reduksiRiwayat, riwayatAwal } from './riwayat-edit';

const pagi = { t: 'PAGI', m: '', s: '', n: '' };

describe('riwayat edit roster', () => {
  it('apply, undo, redo, dan reset menjaga snapshot', () => {
    const satu = reduksiRiwayat(riwayatAwal, { tipe: 'apply', sel: [['u|d', pagi]] });
    expect(satu.kini.get('u|d')).toEqual(pagi);
    const undo = reduksiRiwayat(satu, { tipe: 'undo' });
    expect(undo.kini.size).toBe(0);
    const redo = reduksiRiwayat(undo, { tipe: 'redo' });
    expect(redo.kini.get('u|d')).toEqual(pagi);
    expect(reduksiRiwayat(redo, { tipe: 'reset' })).toEqual(riwayatAwal);
  });

  it('aksi massal menjadi satu langkah undo', () => {
    const state = reduksiRiwayat(riwayatAwal, { tipe: 'apply', sel: [['u|1', pagi], ['u|2', pagi], ['u|3', pagi]] });
    expect(state.lalu).toHaveLength(1);
    expect(reduksiRiwayat(state, { tipe: 'undo' }).kini.size).toBe(0);
  });

  it('apply baru menghapus redo', () => {
    const satu = reduksiRiwayat(riwayatAwal, { tipe: 'apply', sel: [['u|d', pagi]] });
    const undo = reduksiRiwayat(satu, { tipe: 'undo' });
    const baru = reduksiRiwayat(undo, { tipe: 'apply', sel: [['u|d', null]] });
    expect(baru.depan).toEqual([]);
    expect(reduksiRiwayat(baru, { tipe: 'redo' })).toBe(baru);
  });

  it('membuang satu sel dari tampungan sebagai langkah yang bisa diurungkan', () => {
    const dua = reduksiRiwayat(riwayatAwal, { tipe: 'apply', sel: [['u|1', pagi], ['u|2', pagi]] });
    const buang = reduksiRiwayat(dua, { tipe: 'apply', sel: [], buang: ['u|1'] });
    expect([...buang.kini.keys()]).toEqual(['u|2']);
    expect(reduksiRiwayat(buang, { tipe: 'undo' }).kini.has('u|1')).toBe(true);
  });
});
