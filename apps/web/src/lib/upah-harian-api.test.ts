import { describe, expect, it, vi } from 'vitest';
import {
  bacaUpahHarian,
  geserMinggu,
  labelMinggu,
  seninDari,
  tandaiUpahHarian,
  unduhUpahHarian,
} from './upah-harian-api';
import { klien } from './api';
import * as unduhMod from './unduh';

describe('upah-harian-api helpers', () => {
  describe('seninDari', () => {
    it('menghasilkan hari Senin untuk tanggal hari Senin', () => {
      expect(seninDari('2026-11-09')).toBe('2026-11-09');
    });

    it('menghasilkan hari Senin untuk tanggal hari Rabu', () => {
      expect(seninDari('2026-11-11')).toBe('2026-11-09');
    });

    it('menghasilkan hari Senin untuk tanggal hari Minggu', () => {
      expect(seninDari('2026-11-15')).toBe('2026-11-09');
    });

    it('menghitung mundur ke bulan sebelumnya bila hari Minggu jatuh di awal bulan', () => {
      expect(seninDari('2026-11-01')).toBe('2026-10-26');
    });
  });

  describe('geserMinggu', () => {
    it('menggeser maju satu minggu', () => {
      expect(geserMinggu('2026-11-09', 1)).toBe('2026-11-16');
    });

    it('menggeser mundur satu minggu', () => {
      expect(geserMinggu('2026-11-09', -1)).toBe('2026-11-02');
    });

    it('menggeser melintasi pergantian bulan', () => {
      expect(geserMinggu('2026-11-02', -1)).toBe('2026-10-26');
    });
  });

  describe('labelMinggu', () => {
    it('memformat rentang tanggal dalam satu bulan yang sama', () => {
      expect(labelMinggu('2026-11-09')).toBe('9\u201315 Nov 2026');
    });

    it('memformat rentang tanggal melintasi pergantian bulan', () => {
      expect(labelMinggu('2026-10-26')).toBe('26 Okt \u2013 1 Nov 2026');
    });

    it('memformat rentang tanggal melintasi pergantian tahun', () => {
      expect(labelMinggu('2026-12-28')).toBe('28 Des 2026 \u2013 3 Jan 2027');
    });
  });

  describe('API functions', () => {
    it('bacaUpahHarian memanggil klien.get dengan path yang benar', async () => {
      const getSpy = vi.spyOn(klien, 'get').mockResolvedValueOnce({
        senin: '2026-11-09',
        sampai: '2026-11-15',
        boleh_tandai: true,
      } as never);

      const hasil = await bacaUpahHarian('2026-11-09');
      expect(getSpy).toHaveBeenCalledWith('/hris/upah-harian/2026-11-09');
      expect(hasil.senin).toBe('2026-11-09');
    });

    it('tandaiUpahHarian memanggil klien.post dengan path dan body yang benar', async () => {
      const postSpy = vi.spyOn(klien, 'post').mockResolvedValueOnce({
        kunci: 'BANK|123',
        nyala: true,
        lunas: { at: 123456789, oleh: 'Rina HR' },
      } as never);

      const hasil = await tandaiUpahHarian('2026-11-09', 'BANK|123', true);
      expect(postSpy).toHaveBeenCalledWith('/hris/upah-harian/2026-11-09/tandai', {
        kunci: 'BANK|123',
        nyala: true,
      });
      expect(hasil.nyala).toBe(true);
    });

    it('unduhUpahHarian memanggil unduhTerlindungi dengan nama berkas yang benar', async () => {
      const unduhSpy = vi.spyOn(unduhMod, 'unduhTerlindungi').mockResolvedValueOnce(undefined);

      await unduhUpahHarian('2026-11-09');
      expect(unduhSpy).toHaveBeenCalledWith('/hris/upah-harian/2026-11-09/export', 'upah-harian-2026-11-09.csv');
    });
  });
});
