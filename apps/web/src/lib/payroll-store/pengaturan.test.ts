import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuditPengaturan, getPengaturan, simpanPengaturan, validasiPengaturan, type PengaturanPayroll } from './pengaturan';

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

  it('payload TER/BPJS rusak dibuang atau dinormalisasi per baris', () => {
    const p = getPengaturan();
    // Corrupt shapes from storage/hand-editing: loosened on purpose.
    const terRusak = [
      { tahun: 2027, baris: [{ kategori: 'Z', penghasilanSampai: 1000, tarifPersen: 5 }, 'rusak'] },
      { tahun: 2028, baris: [{ kategori: 'A', penghasilanSampai: -500, tarifPersen: 150 }] },
      { tahun: 25.5, baris: [{ kategori: 'A', penghasilanSampai: 1000, tarifPersen: 5 }] },
    ] as unknown as PengaturanPayroll['terPerTahun'];
    const bpjsRusak = [
      { ...p.bpjsPerTahun[0]!, tahun: 2027, kesehatanPersenKaryawan: -3, batasUpahJp: -1 },
      { ...p.bpjsPerTahun[0]!, tahun: 99 },
    ] as unknown as PengaturanPayroll['bpjsPerTahun'];
    simpanPengaturan({ ...p, terPerTahun: terRusak, bpjsPerTahun: bpjsRusak });
    const q = getPengaturan();
    // 2027 TER dropped (no valid rows), 2028 normalized (floor 0, cap 100%).
    expect(q.terPerTahun.map((t) => t.tahun)).toEqual([2028]);
    expect(q.terPerTahun[0]!.baris).toEqual([{ kategori: 'A', penghasilanSampai: 0, tarifPersen: 100 }]);
    // Bad BPJS year dropped, bad fields normalized to range.
    expect(q.bpjsPerTahun.map((t) => t.tahun)).toEqual([2027]);
    expect(q.bpjsPerTahun[0]!.kesehatanPersenKaryawan).toBe(0);
    expect(q.bpjsPerTahun[0]!.batasUpahJp).toBe(0);
  });

  it('payload parsial versi lama bergabung di atas default', () => {
    localStorage.setItem(
      'hris_payroll_pengaturan_v1',
      JSON.stringify({ versi: 1, pengaturan: { cutOffTanggal: 27 }, audit: [] }),
    );
    const q = getPengaturan();
    expect(q.cutOffTanggal).toBe(27);
    expect(q.tarifLemburJam).toBe(10000);
    expect(q.terPerTahun.length).toBeGreaterThan(0);
    expect(q.bpjsPerTahun.length).toBeGreaterThan(0);
  });

  it('store menolak cut-off pecahan, persen >100, dan rupiah negatif', () => {
    const p = getPengaturan();
    expect(validasiPengaturan({ ...p, cutOffTanggal: 25.5 })).toContain(
      'Tanggal cut-off harus bilangan bulat 1–31.',
    );
    expect(
      validasiPengaturan({ ...p, bpjsPerTahun: [{ ...p.bpjsPerTahun[0]!, kesehatanPersenKaryawan: 150 }] }),
    ).toContain('Tabel BPJS: persen harus 0–100%.');
    expect(validasiPengaturan({ ...p, tarifLemburJam: -1 })).toContain(
      'Tarif lembur per jam tidak boleh negatif.',
    );
    expect(validasiPengaturan(p)).toEqual([]);
  });

  it('simpan menormalisasi angka liar ke rentang walau validasi dilewati', () => {
    const p = getPengaturan();
    simpanPengaturan({
      ...p,
      cutOffTanggal: 25.5,
      tarifLemburJam: -5000,
      bpjsPerTahun: [{ ...p.bpjsPerTahun[0]!, kesehatanPersenKaryawan: 150, batasUpahJp: -1 }],
    });
    const q = getPengaturan();
    expect(q.cutOffTanggal).toBe(25);
    expect(q.tarifLemburJam).toBe(0);
    expect(q.bpjsPerTahun[0]!.kesehatanPersenKaryawan).toBe(100);
    expect(q.bpjsPerTahun[0]!.batasUpahJp).toBe(0);
  });

  it('audit mencatat field berubah lama→baru, kosong bila tak ada perubahan', () => {
    simpanPengaturan(getPengaturan());
    expect(getAuditPengaturan()[0]!.ubah).toEqual([]);
    const p = getPengaturan();
    simpanPengaturan({ ...p, cutOffTanggal: 27, plafonKlaim: { ...p.plafonKlaim, parkir: 150000 } });
    const ubah = getAuditPengaturan()[1]!.ubah;
    expect(ubah).toContain('cutOffTanggal: 25 → 27');
    expect(ubah).toContain('plafonKlaim.parkir: 200000 → 150000');
  });

  it('audit dibatasi 100 entri terakhir (I4)', () => {
    for (let i = 0; i < 120; i++) simpanPengaturan({ ...getPengaturan(), cutOffTanggal: 25 + (i % 2) });
    expect(getAuditPengaturan()).toHaveLength(100);
  });

  it('quota penuh → pesan gagal ramah-UI (I6)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('penuh', 'QuotaExceededError');
    });
    expect(() => simpanPengaturan(getPengaturan())).toThrow(/penyimpanan lokal penuh/i);
    vi.restoreAllMocks();
  });
});
