import { describe, expect, it } from 'vitest';
import { LABEL_STATUS_PENGAJUAN, STATUS_TIKET, labelAlasan } from './status';

describe('status labels', () => {
  it('mencakup semua alasan antrean server', () => {
    for (const kode of ['LUAR_AREA', 'TANPA_SHIFT', 'HARI_LIBUR', 'LUAR_SHIFT', 'WAJAH', 'WAJAH_KOSONG']) {
      expect(labelAlasan(kode)).not.toBe(kode);
    }
  });

  it('mencakup semua status pengajuan dan tiket', () => {
    for (const s of ['MENUNGGU', 'MENUNGGU_HRD', 'DISETUJUI', 'DITOLAK', 'DIBATALKAN']) {
      expect(LABEL_STATUS_PENGAJUAN[s]).toBeTruthy();
    }
    expect([...STATUS_TIKET]).toEqual(['Diminta', 'Diproses', 'Review', 'Selesai']);
  });
});
