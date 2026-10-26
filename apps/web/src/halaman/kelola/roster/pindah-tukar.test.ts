import { describe, expect, it } from 'vitest';
import { rencanakanPindah } from './pindah-tukar';

const sumber = { u: 'a', d: '2026-12-14' };
const nilai = { t: 'P', m: '', s: '', n: '' };

describe('rencanakanPindah', () => {
  it('stages pindah ke sel kosong atau OFF', () => {
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai })).toMatchObject({ ok: true, mode: 'pindah', sel: [['a|2026-12-14', null], ['b|2026-12-14', nilai]] });
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai, tujuan: { t: 'OFF', m: '', s: '', n: '' }, tujuanLibur: true })).toMatchObject({ ok: true, mode: 'pindah' });
  });
  it('tukar dua sel terisi dan menolak sel terkunci', () => {
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai, tujuan: { ...nilai, t: 'S' } })).toMatchObject({ ok: true, mode: 'tukar' });
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai, tujuanTerkunci: true })).toMatchObject({ ok: false, alasan: 'Tanggal terkunci.' });
  });
  it('pindah ke setiap shift libur, bukan hanya kode OFF', () => {
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai, tujuan: { ...nilai, t: 'LIB' }, tujuanLibur: true }))
      .toMatchObject({ ok: true, mode: 'pindah' });
  });
  it('menyertakan alasan untuk sel izin dan kru asing', () => {
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai, tujuanTerlarang: 'Ayu cuti · tidak bisa diisi' })).toMatchObject({ ok: false, alasan: expect.stringContaining('cuti') });
    expect(rencanakanPindah(sumber, { u: 'b', d: '2026-12-14' }, { sumber: nilai, bolehKru: (u) => u === 'a' })).toMatchObject({ ok: false });
  });
});
