import { beforeEach, describe, expect, it } from 'vitest';
import { daftarKlaim } from '../../lib/klaim/aturan';
import { daftarLembur } from '../../lib/lembur/aturan';
import { getPengaturan, simpanPengaturan } from '../../lib/payroll-store/pengaturan';
import { bacaBeku, KUNCI_SNAPSHOT, simpanBeku } from '../../lib/payroll-store/beku';
import { simpanStruktur, strukturDummy } from '../../lib/payroll-store/simpan';
import { bulanDalamJendelaThr, susunRun } from './PayrollRun';

// Draft per-crew attendance + per-crew THR (C2/THR): dummy salary only
// (Rp 3jt basic pay) — never a real figure.
const BULAN = '2026-10';

function bersih() {
  for (const k of [
    'hris_payroll_v1',
    'hris_payroll_pengaturan_v1',
    'hris_payroll_meta_v1',
    'hris_lembur_v1',
    'hris_klaim_v1',
    'hris_payroll_snapshot_v1',
    'hris_payroll_setuju_v1',
    'hris_payroll_setuju_sidik_v1',
    'hris_nama',
  ]) {
    localStorage.removeItem(k);
  }
}

function siapkanDuaKru() {
  const p = getPengaturan();
  simpanPengaturan({
    ...p,
    dendaProbation: { aktif: true, telatPerKejadian: 5000, alpaPerHari: 20000 },
  });
  simpanStruktur('kru-a', strukturDummy());
  simpanStruktur('kru-b', strukturDummy());
  localStorage.setItem(
    'hris_payroll_meta_v1',
    JSON.stringify({
      'kru-a': { rekening: '', bank: 'BCA', npwp: '', ptkp: 'TK/0', status: 'probation' },
      'kru-b': { rekening: '', bank: 'BCA', npwp: '', ptkp: 'TK/0', status: 'tetap' },
    }),
  );
}

beforeEach(() => {
  bersih();
  expect(daftarLembur()).toHaveLength(0);
  expect(daftarKlaim()).toHaveLength(0);
});

describe('kehadiran per-kru per-baris (C2)', () => {
  it('telat/alpa beda per baris → denda probation beda', () => {
    siapkanDuaKru();
    const baris = susunRun(BULAN, { kehadiran: { 'kru-a': { telat: 2, alpa: 1 } } });
    const a = baris.find((b) => b.kru === 'kru-a');
    const b = baris.find((b) => b.kru === 'kru-b');
    expect(a?.slip.dendaTelat).toBe(10000);
    expect(a?.slip.dendaAlpa).toBe(20000);
    expect(b?.slip.dendaTelat).toBe(0);
    expect(b?.slip.dendaAlpa).toBe(0);
  });

  it('bawaan 26/26 tanpa denda untuk kru tetap', () => {
    siapkanDuaKru();
    const baris = susunRun(BULAN);
    for (const b of baris) {
      expect(b.kehadiran).toMatchObject({ hadir: 26, hariKerja: 26, alpa: 0, sakit: 0, telat: 0 });
    }
  });
});

describe('THR proporsional + jendela (THR)', () => {
  it('jendela H-7: run Oktober auto-ikut, September tidak', () => {
    expect(bulanDalamJendelaThr('2026-10', '2026-10-20', 7)).toBe(true);
    expect(bulanDalamJendelaThr('2026-09', '2026-10-20', 7)).toBe(false);
    expect(bulanDalamJendelaThr('2026-11', '2026-10-20', 7)).toBe(false);
    expect(bulanDalamJendelaThr('2026-10', '', 7)).toBe(false);
  });

  it('proporsi per kru: 12 bulan vs 6 bulan ≈ 2x', () => {
    siapkanDuaKru();
    const baris = susunRun(BULAN, {
      hariRaya: '2026-10-20',
      masaKerjaPerKru: { 'kru-a': 12, 'kru-b': 6 },
    });
    const a = baris.find((b) => b.kru === 'kru-a');
    const b = baris.find((b) => b.kru === 'kru-b');
    expect(a?.mauThr).toBe(true);
    expect(a?.slip.thr).toBe(3000000);
    expect(b?.slip.thr).toBe(1500000);
  });

  it('di luar jendela tanpa THR kecuali override manual', () => {
    siapkanDuaKru();
    const tanpa = susunRun('2026-09', { hariRaya: '2026-10-20' });
    expect(tanpa.every((b) => b.slip.thr === 0)).toBe(true);
    const manual = susunRun('2026-09', { hariRaya: '2026-10-20', thrManual: { 'kru-a': true } });
    expect(manual.find((b) => b.kru === 'kru-a')?.slip.thr).toBe(3000000);
    expect(manual.find((b) => b.kru === 'kru-b')?.slip.thr).toBe(0);
  });
});

describe('sumber snapshot tunggal (I1)', () => {
  it('KUNCI_SNAPSHOT hanya dari beku.ts dan simpanBeku round-trip', () => {
    expect(KUNCI_SNAPSHOT).toBe('hris_payroll_snapshot_v1');
    siapkanDuaKru();
    const draf = susunRun(BULAN);
    simpanBeku(
      BULAN,
      Object.fromEntries(draf.map((b) => [b.kru, { nama: b.nama, bank: b.bank, rekening: b.rekening, slip: b.slip }])),
    );
    const beku = bacaBeku(BULAN);
    expect(Object.keys(beku).sort()).toEqual(['kru-a', 'kru-b']);
  });
});
