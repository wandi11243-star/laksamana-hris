import type { TodayResponse } from '@laksamana/api';
import { describe, expect, it } from 'vitest';
import { halamanDari, tertutup } from '../../lib/halaman-akses';
import { panduanUntuk } from './akses';
import { DAFTAR_BAB } from './data';

const today = (t: Partial<TodayResponse>) => ({ lingkup: 'sendiri', perhatian: [], ...t }) as TodayResponse;
const seksi = (t: TodayResponse) => panduanUntuk(DAFTAR_BAB, t).daftar.flatMap((b) => b.seksi.map((s) => s.id));
const rute = (t: TodayResponse) => panduanUntuk(DAFTAR_BAB, t).daftar.flatMap((b) => b.seksi.flatMap((s) => s.rute ?? []));

describe('panduan mengikuti akses', () => {
  it('kru biasa tidak melihat bagian Kelola', () => {
    const t = today({});
    expect(panduanUntuk(DAFTAR_BAB, t).peran).toEqual(['kru']);
    expect(rute(t).filter((r) => r.startsWith('/kelola'))).toEqual([]);
    expect(seksi(t)).toContain('flow-absen-kru');
    expect(seksi(t)).not.toContain('kelola-karyawan-organisasi');
  });

  it('pekerja harian hanya membaca bagian miliknya', () => {
    const t = today({ jenis: 'DW' });
    expect(seksi(t)).toContain('absen-pekerja-harian');
    expect(seksi(t)).not.toContain('jenis-pengajuan-kru');
  });

  it('admin HRIS melihat bagian Kelola', () => {
    expect(seksi(today({ lingkup: 'semua', bolehKelola: true }))).toContain('kelola-karyawan-organisasi');
  });

  it('halaman yang ditutup ikut hilang dari panduan', () => {
    const t = today({ halamanDitutup: ['/absen', '/riwayat', '/jadwal-saya', '/upah-saya'], jenis: 'DW' });
    expect(rute(t)).not.toContain('/absen');
    expect(seksi(t)).toContain('peta-peran');
  });
});

describe('halaman yang bisa ditutup', () => {
  it('memakai rute terpanjang, termasuk tab satu halaman', () => {
    expect(halamanDari('/kelola/shift')?.kunci).toBe('/kelola/roster');
    expect(halamanDari('/kelola/payroll/slip/u1')?.kunci).toBe('/kelola/payroll/run');
    expect(halamanDari('/jadwal-saya')?.kunci).toBe('/jadwal-saya');
    expect(halamanDari('/kelola/akses')).toBeUndefined();
    expect(halamanDari('/profil')).toBeUndefined();
  });

  it('menutup Beranda Kelola tidak menutup halaman di bawahnya', () => {
    expect(tertutup('/kelola', ['/kelola'])).toBe(true);
    expect(tertutup('/kelola/karyawan', ['/kelola'])).toBe(false);
  });
});
