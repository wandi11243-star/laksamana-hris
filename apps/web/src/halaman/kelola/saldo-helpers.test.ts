import { describe, expect, it, vi } from 'vitest';
import type { MutasiItem, SaldoRow } from '@laksamana/api';
import { hariIniWib } from '../../lib/tanggal-wib';
import {
  barisRingkasanSaldo,
  filterMutasi,
  filterSaldo,
  hitungHangusDekat,
  kedaluwarsaTerdekat,
  urutSaldo,
  validasiAdjust,
} from './saldo-helpers';

function baris(user_id: string, nama: string, ph = 1, cuti = 8): SaldoRow {
  return {
    user_id,
    nama,
    PH: { saldo: ph, hangus_dekat: [] },
    CUTI: { saldo: cuti, jatah_tahunan: 12 },
  };
}

describe('saldo-helpers', () => {
  it('menyaring nama case-insensitive dan id', () => {
    const daftar = [baris('u-andry', 'Andry'), baris('u-bima', 'Bima')];
    expect(filterSaldo(daftar, 'ayu'.replace('ayu', 'andry'),).length).toBe(1);
    expect(filterSaldo(daftar, 'U-BIMA').length).toBe(1);
    expect(filterSaldo(daftar, '  ').length).toBe(2);
  });

  it('menghitung kedaluwarsa terdekat dan hangus ≤14 hari', () => {
    const r = baris('u1', 'Ayu');
    r.PH.hangus_dekat = [
      { id: 'a', sisa: 1, kedaluwarsa: '2026-11-05', tanggal: '2026-08-05' },
      { id: 'b', sisa: 1, kedaluwarsa: '2026-12-20', tanggal: '2026-09-20' },
    ];
    expect(kedaluwarsaTerdekat(r)).toBe('2026-11-05');
    // 2026-10-28 -> 2026-11-05 = 8 hari (masuk), 2026-12-20 jauh (keluar).
    expect(hitungHangusDekat(r, 14, '2026-10-28').length).toBe(1);
    expect(hitungHangusDekat(r, 14, '2026-12-25').length).toBe(0);
  });

  it('mengurutkan nama, saldo, dan hangus', () => {
    const daftar = [baris('u2', 'Bima', 2, 5), baris('u1', 'Ayu', 1, 8)];
    expect(urutSaldo(daftar, 'nama', 1)[0]?.user_id).toBe('u1');
    expect(urutSaldo(daftar, 'cuti', -1)[0]?.user_id).toBe('u1');
    expect(urutSaldo(daftar, 'ph', 1)[0]?.user_id).toBe('u1');
  });

  it('menyaring mutasi per jenis', () => {
    const mutasi = [
      { id: '1', tanggal: '2026-10-01', jenis: 'CUTI', delta: -1, sumber: 'PENGAJUAN x', catatan: '', kedaluwarsa: null },
      { id: '2', tanggal: '2026-10-02', jenis: 'PH', delta: 1, sumber: 'JADWAL_LAMA y', catatan: '', kedaluwarsa: '2027-01-02' },
    ] as MutasiItem[];
    expect(filterMutasi(mutasi, '').length).toBe(2);
    expect(filterMutasi(mutasi, 'PH').length).toBe(1);
  });

  it('memetakan ringkasan untuk ekspor', () => {
    const out = barisRingkasanSaldo([baris('u1', 'Ayu')]);
    expect(out[0]).toMatchObject({ nama: 'Ayu', user_id: 'u1', ph_saldo: 1, cuti_saldo: 8, jatah_tahunan: 12 });
  });

  it('menolak delta NaN, nol, dan di luar ±365', () => {
    expect(validasiAdjust('u1', 'CUTI', 'abc', 'koreksi').ok).toBe(false);
    expect(validasiAdjust('u1', 'CUTI', '0', 'koreksi').ok).toBe(false);
    expect(validasiAdjust('u1', 'CUTI', '400', 'koreksi').ok).toBe(false);
    expect(validasiAdjust('u1', 'CUTI', '-400', 'koreksi').ok).toBe(false);
    expect(validasiAdjust('', 'CUTI', '1', 'koreksi').ok).toBe(false);
    expect(validasiAdjust('u1', 'CUTI', '2', '').ok).toBe(false);
    expect(validasiAdjust('u1', 'CUTI', '2', 'koreksi')).toMatchObject({ ok: true, delta: 2 });
  });

  it('menghitung dari WIB walau jam perangkat di zona lain (batas tengah malam)', () => {
    vi.useFakeTimers();
    try {
      // 2026-10-28 00:30 WIB = 2026-10-27 17:30 UTC: kalender UTC masih kemarin.
      vi.setSystemTime(new Date('2026-10-27T17:30:00Z'));
      expect(hariIniWib()).toBe('2026-10-28');
      const r = baris('u1', 'Ayu');
      // Hangus "besok WIB": sisa 1 hari, bukan 2 seperti kalender UTC.
      r.PH.hangus_dekat = [{ id: 'a', sisa: 1, kedaluwarsa: '2026-10-29', tanggal: '2026-07-29' }];
      expect(hitungHangusDekat(r, 14).length).toBe(1);
      // Tepat di ambang: 14 hari dari WIB tapi 15 hari dari UTC.
      r.PH.hangus_dekat = [{ id: 'b', sisa: 2, kedaluwarsa: '2026-11-11', tanggal: '2026-08-11' }];
      expect(hitungHangusDekat(r, 14).length).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
