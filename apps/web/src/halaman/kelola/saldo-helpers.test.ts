import { describe, expect, it, vi } from 'vitest';
import type { MutasiItem, SaldoRow } from '@laksamana/api';
import { hariIniWib } from '../../lib/tanggal-wib';
import {
  barisRingkasanSaldo,
  barisRiwayatSaldo,
  filterDivisi,
  filterHangus,
  filterMutasi,
  filterSaldo,
  hitungHangusDekat,
  hitunganHangus,
  isEarnPH,
  kedaluwarsaTerdekat,
  parseImporJson,
  selBersih,
  urutSaldo,
  validasiAdjust,
  totalSaldo,
  validasiKoreksiKedaluwarsa,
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

  it('hitungan hangus memakai himpunan tersaring yang sama untuk badge, label, dan ekspor', () => {
    const r = baris('u1', 'Ayu');
    r.PH.hangus_dekat = [
      { id: 'dekat', sisa: 1, kedaluwarsa: '2026-11-05', tanggal: '2026-08-05' },
      { id: 'jauh', sisa: 9, kedaluwarsa: '2026-12-20', tanggal: '2026-09-20' },
      { id: 'lewat', sisa: -3, kedaluwarsa: '2026-10-25', tanggal: '2026-07-25' },
    ];
    const hitung = hitunganHangus(r, 14, '2026-10-28');
    expect(hitung.daftar.map((h) => h.id)).toEqual(['dekat']);
    expect(hitung.terdekat).toBe('2026-11-05');
    // Label mentah masih menunjuk tanggal lewat, hitungan tersaring tidak.
    expect(kedaluwarsaTerdekat(r)).toBe('2026-10-25');
    const ringkas = barisRingkasanSaldo([r], 14, '2026-10-28');
    expect(ringkas[0]).toMatchObject({ hangus_jumlah: 1, kedaluwarsa_terdekat: '2026-11-05' });
  });

  it('sel bersih mengawali rumus berbahaya dengan kutip tanpa menghapus data', () => {
    expect(selBersih('=HYPERLINK("http://x","klik")')).toBe("'=HYPERLINK(\"http://x\",\"klik\")");
    expect(selBersih('+1 hari')).toBe("'+1 hari");
    expect(selBersih('-1 hari')).toBe("'-1 hari");
    expect(selBersih('@komentar')).toBe("'@komentar");
    expect(selBersih('\tFORMULA')).toBe("'\tFORMULA");
    expect(selBersih('\rFORMULA')).toBe("'\rFORMULA");
    expect(selBersih('acara keluarga')).toBe('acara keluarga');
    expect(selBersih('')).toBe('');
  });

  it('ringkasan menyanitasi nama dan riwayat menyanitasi sumber/catatan', () => {
    const r = baris('u1', '=Ayu');
    const ringkas = barisRingkasanSaldo([r], 14, '2026-10-28');
    expect(ringkas[0]?.nama).toBe("'=Ayu");
    const mutasi = [
      { id: '1', tanggal: '2026-10-01', jenis: 'CUTI', delta: -1, sumber: '=SUM(A1:A2)', catatan: '=HYPERLINK("http://x","klik")', kedaluwarsa: null },
    ] as MutasiItem[];
    const out = barisRiwayatSaldo(mutasi, { user_id: 'u1', nama: 'Ayu' });
    expect(out[0]).toMatchObject({
      user_id: 'u1',
      nama: 'Ayu',
      sumber: "'=SUM(A1:A2)",
      catatan: "'=HYPERLINK(\"http://x\",\"klik\")",
    });
  });

  it('riwayat menyertakan identitas pemilik per baris', () => {
    const mutasi = [
      { id: '1', tanggal: '2026-10-01', jenis: 'PH', delta: 1, sumber: 'JADWAL_LAMA', catatan: '', kedaluwarsa: '2026-11-05' },
    ] as MutasiItem[];
    const out = barisRiwayatSaldo(mutasi, { user_id: 'u-ayu', nama: 'Ayu' });
    expect(out[0]).toMatchObject({ user_id: 'u-ayu', nama: 'Ayu', tanggal: '2026-10-01' });
    const tanpaPemilik = barisRiwayatSaldo(mutasi);
    expect(tanpaPemilik[0]).toMatchObject({ user_id: '', nama: '' });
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

  it('mengenali baris earn PH untuk koreksi kedaluwarsa', () => {
    const earn = { id: '1', tanggal: '2026-10-01', jenis: 'PH', delta: 1, sumber: 'JADWAL_LAMA', catatan: '', kedaluwarsa: '2026-11-05' } as MutasiItem;
    expect(isEarnPH(earn)).toBe(true);
    expect(isEarnPH({ ...earn, delta: -1 })).toBe(false);
    expect(isEarnPH({ ...earn, jenis: 'CUTI' })).toBe(false);
  });

  it('memvalidasi koreksi kedaluwarsa: catatan wajib, tanggal opsional', () => {
    expect(validasiKoreksiKedaluwarsa('m1', '', '2026-11-05').ok).toBe(false);
    expect(validasiKoreksiKedaluwarsa('', 'ralat', '2026-11-05').ok).toBe(false);
    expect(validasiKoreksiKedaluwarsa('m1', 'ralat', 'bukan-tanggal').ok).toBe(false);
    expect(validasiKoreksiKedaluwarsa('m1', 'ralat', '2026-11-05').ok).toBe(true);
    expect(validasiKoreksiKedaluwarsa('m1', 'ralat', '').ok).toBe(true);
  });

  it('mengurai JSON impor: struktur, baris, dan batas', () => {
    expect(parseImporJson('').ok).toBe(false);
    expect(parseImporJson('{bukan').ok).toBe(false);
    expect(parseImporJson('{"user":"u1"}').ok).toBe(false);
    expect(parseImporJson('[]').ok).toBe(false);
    expect(parseImporJson('[{"user":"","jenis":"PH","jumlah":1,"tanggal":"2026-10-01"}]').ok).toBe(false);
    expect(parseImporJson('[{"user":"u1","jenis":"XX","jumlah":1,"tanggal":"2026-10-01"}]').ok).toBe(false);
    expect(parseImporJson('[{"user":"u1","jenis":"PH","jumlah":0,"tanggal":"2026-10-01"}]').ok).toBe(false);
    expect(parseImporJson('[{"user":"u1","jenis":"PH","jumlah":1,"tanggal":"01-10-2026"}]').ok).toBe(false);
    const bagus = parseImporJson('[{"user":"u-ayu","jenis":"PH","jumlah":1,"tanggal":"2026-10-01"}]');
    expect(bagus.ok).toBe(true);
    expect(bagus.mutasi).toHaveLength(1);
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

describe('saldo-helpers: ringkasan dan filter baru', () => {
  const kini = '2026-11-17';
  const a = baris('u-a', 'Ayu', 2, 8);
  a.PH.hangus_dekat = [{ id: 'h', sisa: 1, kedaluwarsa: '2026-11-20', tanggal: '2026-08-20' }];
  const b = baris('u-b', 'Bima', 0, 5);
  b.PH.hangus_dekat = [{ id: 'h2', sisa: 1, kedaluwarsa: '2027-02-01', tanggal: '2026-11-01' }];
  const c = baris('u-c', 'Citra', 3, 12);

  it('menjumlah orang, sisa cuti, sisa PH, dan orang dengan PH hangus ≤14 hari', () => {
    expect(totalSaldo([a, b, c], 14, kini)).toEqual({ orang: 3, cuti: 25, ph: 5, hangus: 1 });
    expect(totalSaldo([], 14, kini)).toEqual({ orang: 0, cuti: 0, ph: 0, hangus: 0 });
  });

  it('filterHangus hanya meloloskan yang hangus dalam jendela', () => {
    expect(filterHangus([a, b, c], 14, kini).map((r) => r.user_id)).toEqual(['u-a']);
  });

  it('filterDivisi memakai peta id ke divisi; kosong berarti semua', () => {
    const peta = new Map([['u-a', 'Dapur'], ['u-b', 'Bar'], ['u-c', 'Dapur']]);
    expect(filterDivisi([a, b, c], '', peta)).toHaveLength(3);
    expect(filterDivisi([a, b, c], 'Dapur', peta).map((r) => r.user_id)).toEqual(['u-a', 'u-c']);
    expect(filterDivisi([a, b, c], 'Gudang', peta)).toEqual([]);
  });
});
