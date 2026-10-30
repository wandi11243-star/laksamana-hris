import { describe, expect, it } from 'vitest';
import { ringkasBiaya } from './PayrollLaporan';
import { hitungGaji, type SlipHitung } from '../../lib/payroll/hitung';
import { getPengaturan } from '../../lib/payroll-store/pengaturan';
import { strukturDummy } from '../../lib/payroll-store/simpan';

// Cost rollup proof (Task 7 fix P3): rapel (+/-) and bonus join the report
// total and the export columns. Dummy salary only — never a real figure.

function slipDasar(rapel: number): SlipHitung {
  return hitungGaji(
    {
      ...strukturDummy(),
      hadir: 26,
      hariKerja: 26,
      lemburJam: 0,
      klaimDisetujui: 0,
      alpaHari: 0,
      sakitHari: 0,
      telatKali: 0,
      statusKaryawan: 'tetap',
      rapel,
      bulan: '2026-10',
      tahun: 2026,
    },
    getPengaturan(),
  );
}

describe('ringkasBiaya', () => {
  it('total memuat rapel dan bonus', () => {
    const a = slipDasar(50000);
    const b = { ...slipDasar(-20000), bonus: 100000 } as SlipHitung;
    const total = ringkasBiaya([{ slip: a }, { slip: b }]);
    expect(total.rapel).toBe(30000);
    expect(total.bonus).toBe(100000);
    expect(total.semua).toBe(total.gaji + total.lembur + total.klaim + total.thr + 30000 + 100000 + total.bpjsPerusahaan);
  });

  it('nol bila tak ada rapel dan bonus', () => {
    const total = ringkasBiaya([{ slip: slipDasar(0) }]);
    expect(total.rapel).toBe(0);
    expect(total.bonus).toBe(0);
    expect(total.semua).toBe(total.gaji + total.lembur + total.klaim + total.thr + total.bpjsPerusahaan);
  });
});
