import { describe, expect, it } from 'vitest';
import { jejakMewakili, labelJenisKalender, teksMewakili, teksSisaDelegasi } from './delegasi';

describe('jejak mewakili', () => {
  it('menulis siapa memutus dan Kepala yang diwakili', () => {
    const p = { head_oleh: 'Budi', tahapan: [
      { id: 't1', urutan: 1, peran: 'KEPALA_DIVISI', status: 'DISETUJUI', oleh_id: 'u-budi', mewakili_id: 'u-arif', mewakili: 'Arif' },
      { id: 't2', urutan: 2, peran: 'HR', status: 'MENUNGGU', mewakili: null },
    ] };
    expect(jejakMewakili(p)).toEqual({ oleh: 'Budi', kepala: 'Arif' });
    expect(teksMewakili(p)).toBe('Diputus oleh Budi, mewakili Arif');
  });

  it('tidak menulis apa pun bila Kepala sungguhan atau HR yang memutus', () => {
    expect(teksMewakili({ head_oleh: 'Arif', tahapan: [{ id: 't1', urutan: 1, peran: 'KEPALA_DIVISI', status: 'DISETUJUI', mewakili: null }] })).toBeNull();
    expect(teksMewakili({ head_oleh: 'Arif' })).toBeNull();
  });
});

describe('teksSisaDelegasi', () => {
  it('menghitung hari terakhir sebagai berakhir hari ini', () => {
    expect(teksSisaDelegasi({ status: 'AKTIF', mulai: '2026-11-16', sampai: '2026-11-18' }, '2026-11-18')).toBe('Berakhir hari ini');
    expect(teksSisaDelegasi({ status: 'AKTIF', mulai: '2026-11-16', sampai: '2026-11-20' }, '2026-11-18')).toBe('Sisa 3 hari');
    expect(teksSisaDelegasi({ status: 'AKAN_DATANG', mulai: '2026-11-21', sampai: '2026-11-25' }, '2026-11-18')).toBe('Mulai 3 hari lagi');
    expect(teksSisaDelegasi({ status: 'SELESAI', mulai: '2026-11-01', sampai: '2026-11-05' }, '2026-11-18')).toBe('');
  });
});

describe('labelJenisKalender', () => {
  it('memberi label untuk tiga jenis', () => {
    expect(labelJenisKalender('NASIONAL')).toBe('Libur nasional');
    expect(labelJenisKalender('PERUSAHAAN')).toBe('Libur perusahaan');
    expect(labelJenisKalender('CUTI_BERSAMA')).toBe('Cuti bersama');
  });
});
