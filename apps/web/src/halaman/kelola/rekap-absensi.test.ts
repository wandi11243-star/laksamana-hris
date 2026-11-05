import { describe, expect, it } from 'vitest';
import type { BarisRekapAbsensi } from '@laksamana/api';
import { barisHarian, barisRingkasan, jumlahTotal, KODE_STATUS } from './rekap-absensi';

const orang: BarisRekapAbsensi = {
  user_id: 'u1', nama: 'Ayu', divisi_id: '1', divisi: 'Dapur', jabatan: 'Koki',
  hari: { '2026-10-01': { status: 'TELAT', shift: 'Pagi', masuk: '07:10', pulang: '16:00', telat_menit: 10 } },
  total: { hadir: 1, telat: 1, tidak_lengkap: 0, alfa: 2, cuti: 0, ph: 0, izin: 0, izin_dibayar: 0, izin_tak_dibayar: 0, luar_masa: 0, libur: 0, belum_dijadwalkan: 1, akan_datang: 0, telat_menit: 10 },
};

describe('rekap absensi transforms', () => {
  it('sums every total across selected people', () => {
    expect(jumlahTotal([orang, { ...orang, user_id: 'u2', total: { ...orang.total, hadir: 2, alfa: 1 } }])).toMatchObject({ hadir: 3, alfa: 3, telat_menit: 20 });
  });

  it('builds summary and day code sheet rows', () => {
    expect(barisRingkasan([orang])[0]).toMatchObject({ nama: 'Ayu', hadir: 1, alfa: 2 });
    expect(barisHarian([orang], ['2026-10-01', '2026-10-02'])[0]).toMatchObject({ '2026-10-01': 'T', '2026-10-02': '·' });
    expect(KODE_STATUS.BELUM_DIJADWALKAN).toBe('–');
  });
});
