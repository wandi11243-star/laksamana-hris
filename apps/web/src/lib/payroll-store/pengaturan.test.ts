import { beforeEach, describe, expect, it } from 'vitest';
import { getAuditPengaturan, getPengaturan, simpanPengaturan } from './pengaturan';

beforeEach(() => {
  localStorage.removeItem('hris_payroll_pengaturan_v1');
  localStorage.removeItem('hris_nama');
});

it('default cut-off 25, bisa diubah', () => {
  expect(getPengaturan().cutOffTanggal).toBe(25);
  simpanPengaturan({ ...getPengaturan(), cutOffTanggal: 27 });
  expect(getPengaturan().cutOffTanggal).toBe(27);
  simpanPengaturan({ ...getPengaturan(), cutOffTanggal: 25 });
});

describe('pengaturan payroll', () => {
  it('default angka bisnis sesuai brief', () => {
    const p = getPengaturan();
    expect(p.tarifLemburJam).toBe(10000);
    expect(p.maksLemburJamHari).toBe(4);
    expect(p.pembagiJam).toBe(173);
    expect(p.overtimeLeaveJam).toBe(10);
    expect(p.pembulatan).toBe('ratusan');
    expect(p.thrHMinus).toBe(7);
    expect(p.bankUtama).toBe('BCA');
    // Dummy-only fixture (Rp 3.000.000 crew in the plan): settings must
    // never bake a salary in, so nothing here references one.
    expect(p.plafonKlaim.parkir).toBe(200000);
    expect(p.jabatanEligible).toEqual([]);
    expect(p.terPerTahun.length).toBeGreaterThan(0);
    expect(p.bpjsPerTahun.length).toBeGreaterThan(0);
  });

  it('plafon, denda probation, dan jabatan eligible ikut tersimpan', () => {
    const p = getPengaturan();
    simpanPengaturan({
      ...p,
      plafonKlaim: { ...p.plafonKlaim, bbm: 300000 },
      dendaProbation: { ...p.dendaProbation, aktif: true, telatPerKejadian: 5000 },
      jabatanEligible: ['kru', 'barista'],
    });
    const q = getPengaturan();
    expect(q.plafonKlaim.bbm).toBe(300000);
    expect(q.dendaProbation).toMatchObject({ aktif: true, telatPerKejadian: 5000 });
    expect(q.jabatanEligible).toEqual(['kru', 'barista']);
  });

  it('tabel TER dan BPJS per tahun bisa ditambah dan tersimpan', () => {
    const p = getPengaturan();
    simpanPengaturan({
      ...p,
      terPerTahun: [
        ...p.terPerTahun,
        { tahun: 2027, baris: [{ kategori: 'A', penghasilanSampai: 5400000, tarifPersen: 0 }] },
      ],
      bpjsPerTahun: [
        ...p.bpjsPerTahun,
        { ...p.bpjsPerTahun[0]!, tahun: 2027 },
      ],
    });
    const q = getPengaturan();
    expect(q.terPerTahun.some((t) => t.tahun === 2027)).toBe(true);
    expect(q.bpjsPerTahun.some((t) => t.tahun === 2027)).toBe(true);
  });

  it('data rusak atau versi asing jatuh ke default, bukan error', () => {
    localStorage.setItem('hris_payroll_pengaturan_v1', '{bukan json');
    expect(getPengaturan().cutOffTanggal).toBe(25);
    localStorage.setItem(
      'hris_payroll_pengaturan_v1',
      JSON.stringify({ versi: 99, pengaturan: { cutOffTanggal: 1 } }),
    );
    expect(getPengaturan().cutOffTanggal).toBe(25);
  });

  it('hasil getPengaturan adalah salinan, mutasi tidak bocor ke store', () => {
    const p = getPengaturan();
    p.plafonKlaim.parkir = 1;
    p.jabatanEligible.push('kru');
    expect(getPengaturan().plafonKlaim.parkir).toBe(200000);
    expect(getPengaturan().jabatanEligible).toEqual([]);
  });

  it('simpan mencatat audit siapa dan kapan', () => {
    localStorage.setItem('hris_nama', 'HR Uji');
    simpanPengaturan(getPengaturan());
    const audit = getAuditPengaturan();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ oleh: 'HR Uji', aksi: 'simpan' });
    expect(audit[0]!.kapan).not.toBe('');
  });
});
