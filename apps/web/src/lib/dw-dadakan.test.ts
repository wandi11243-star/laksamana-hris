import { describe, expect, it } from 'vitest';
import type { DwDadakanBaris } from '@laksamana/api';
import { bendera, jamDadakan } from './dw-dadakan';

const punch = (extra = {}) => ({ id: 'p', jam: '09:00', status: 'VALID', dalam_area: true, jarak_m: 10, wajah_cocok: true, ...extra });
const baris = (extra: Partial<DwDadakanBaris> = {}): DwDadakanBaris => ({
  key: 'DW1|2026-12-01', dw_id: 'DW1', nama: 'Rina', hp: null, tgl: '2026-12-01', alasan: '',
  masuk: punch(), pulang: null, lupa_pulang: false, status: 'MENUNGGU', ajuan_id: null, ajuan_hari_itu: [], usulan: { mulai: '09:00', selesai: '17:00' }, ...extra,
});

describe('bendera', () => {
  it('bersih: tidak ada tanda', () => {
    expect(bendera(baris())).toEqual([]);
  });
  it('di luar area memuat jarak yang dibulatkan', () => {
    expect(bendera(baris({ masuk: punch({ dalam_area: false, jarak_m: 182.6 }) })).map((b) => b.label)).toEqual(['Di luar area (183 m)']);
  });
  it('wajah tidak cocok dan lupa pulang', () => {
    const t = bendera(baris({ pulang: punch({ wajah_cocok: false }), lupa_pulang: true }));
    expect(t.map((b) => b.kunci)).toEqual(['wajah', 'lupa_pulang']);
  });
  it('nilai null (tidak diketahui) tidak ditandai', () => {
    expect(bendera(baris({ masuk: punch({ dalam_area: null, wajah_cocok: null, jarak_m: null }) }))).toEqual([]);
  });
});

describe('jamDadakan', () => {
  it('masuk dan pulang, masuk saja, atau belum ada', () => {
    expect(jamDadakan('08:10', '17:02')).toBe('Masuk 08:10 · Pulang 17:02');
    expect(jamDadakan('08:10', null)).toBe('Masuk 08:10');
    expect(jamDadakan(null, null)).toBe('Belum ada absen');
  });
});
