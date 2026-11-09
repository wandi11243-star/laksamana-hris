import { describe, expect, it } from 'vitest';
import { LABEL_AKSI_REKRUTMEN, labelSumberLamaran, labelStatusRekrutmen, tindakanBerikutnya } from './rekrutmen-status';

describe('status rekrutmen', () => {
  it('memberi label semua aksi dari API', () => {
    expect(Object.values(LABEL_AKSI_REKRUTMEN)).toEqual([
      'Saring',
      'Panggil',
      'Lihat jadwal',
      'Catat hasil',
      'Tawarkan',
      'Catat jawaban',
      'Lanjutkan',
      'Jadikan karyawan',
      'Masukkan ke pool',
    ]);
  });
  it('menyediakan tindakan berikutnya untuk empat tahap aktif', () => {
    expect(tindakanBerikutnya('BARU')).toEqual({ ke: 'DISARING', label: 'Saring' });
    expect(tindakanBerikutnya('DISARING')).toEqual({ ke: 'INTERVIEW', label: 'Ajak wawancara' });
    expect(tindakanBerikutnya('INTERVIEW')).toEqual({ ke: 'DITAWARI', label: 'Tawarkan' });
    expect(tindakanBerikutnya('DITAWARI')).toEqual({ ke: 'DITERIMA', label: 'Tandai diterima' });
    expect(tindakanBerikutnya('DITERIMA')).toBeNull();
    expect(tindakanBerikutnya('MUNDUR')).toBeNull();
  });

  it('memberi label tahap dan sumber dalam bahasa UI', () => {
    expect(['BARU', 'DISARING', 'INTERVIEW', 'DITAWARI', 'DITERIMA', 'DITOLAK', 'MUNDUR'].map(labelStatusRekrutmen))
      .toEqual(['Baru', 'Disaring', 'Wawancara', 'Ditawari', 'Diterima', 'Ditolak', 'Mundur']);
    expect(['WA', 'DATANG', 'RUJUKAN', 'MEDSOS', 'ARSIP', 'LAINNYA', 'WEBSITE'].map(labelSumberLamaran))
      .toEqual(['WhatsApp', 'Datang langsung', 'Rujukan', 'Media sosial', 'Arsip', 'Lainnya', 'Website']);
  });
});
