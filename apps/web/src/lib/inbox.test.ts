import type { KoreksiAbsenDetail, Pengajuan, UbahShiftDetail } from '@laksamana/api';
import { describe, expect, it } from 'vitest';
import { susunNotifikasi } from './inbox';

const p = (x: Partial<Pengajuan>) =>
  ({ id: 'p1', user_id: 'u1', jenis: 'CUTI', status: 'DISETUJUI', tgl_mulai: '2026-12-01', tgl_selesai: '2026-12-02', head_oleh: 'Kepala', hrd_oleh: 'HRD', head_at: 10, hrd_at: 20, ...x }) as Pengajuan;

describe('susunNotifikasi', () => {
  it('hanya milik sendiri yang sudah diputus, terbaru dulu', () => {
    const ubah = [{ id: 'u', user_id: 'u1', status: 'DITOLAK', diputus_at: 30, diputus_oleh: 'Kepala', tanggal_kerja: '2026-12-03', shift_lama: { kode: 'P' }, shift_baru: { kode: 'S' } }] as unknown as UbahShiftDetail[];
    const koreksi = [{ id: 'k', user_id: 'lain', status: 'DISETUJUI', diputus_at: 40 }] as unknown as KoreksiAbsenDetail[];
    const out = susunNotifikasi('u1', [p({}), p({ id: 'p2', status: 'MENUNGGU' as Pengajuan['status'] }), p({ id: 'p3', user_id: 'lain' })], ubah, koreksi);
    expect(out.map((n) => n.judul)).toEqual(['Ubah shift ditolak', 'Cuti disetujui']);
    expect(out[1]?.oleh).toBe('HRD');
  });

  it('menunggu HRD memakai waktu dan nama kepala', () => {
    const [n] = susunNotifikasi('u1', [p({ status: 'MENUNGGU_HRD', hrd_at: 0 })], [], []);
    expect(n).toMatchObject({ oleh: 'Kepala', waktu: 10, judul: 'Cuti disetujui kepala, menunggu HRD' });
  });
});
