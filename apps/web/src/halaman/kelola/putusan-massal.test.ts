import { describe, expect, it, vi } from 'vitest';
import { jalankanMassal, kunciItem } from './putusan-massal';
import type { ItemKeputusan } from '../../lib/keputusan';

// Bulk runner: sequential per-item calls, progress ticks, failures captured
// per item without stopping the run.
function item(jenis: ItemKeputusan['jenis'], id: string, nama: string): ItemKeputusan {
  return { jenis, id, nama, divisi: '', tanggal: '', waktu: 0, ringkas: '', asli: {} } as unknown as ItemKeputusan;
}

describe('jalankanMassal', () => {
  it('kunci unik per jenis dan id', () => {
    expect(kunciItem(item('absen', '1', 'A'))).toBe('absen-1');
    expect(kunciItem(item('pengajuan', '1', 'A'))).toBe('pengajuan-1');
  });

  it('semua berhasil melaporkan progres berurutan', async () => {
    const putuskan = vi.fn(async () => {});
    const lapor = vi.fn();
    const hasil = await jalankanMassal([item('absen', '1', 'A'), item('pengajuan', '2', 'B')], putuskan, lapor);
    expect(putuskan).toHaveBeenCalledTimes(2);
    expect(lapor.mock.calls).toEqual([[1, 2], [2, 2]]);
    expect(putuskan.mock.invocationCallOrder[0]).toBeLessThan(putuskan.mock.invocationCallOrder[1]!);
    expect(hasil).toEqual({
      berhasil: 2,
      gagal: 0,
      hasil: [
        { kunci: 'absen-1', nama: 'A', ok: true, pesan: '' },
        { kunci: 'pengajuan-2', nama: 'B', ok: true, pesan: '' },
      ],
    });
  });

  it('satu gagal tidak menghentikan yang lain', async () => {
    const putuskan = vi.fn(async (target: ItemKeputusan) => {
      if (target.id === '2') throw new Error('Sudah diputus orang lain.');
    });
    const hasil = await jalankanMassal(
      [item('absen', '1', 'A'), item('koreksi', '2', 'B'), item('profil', '3', 'C')],
      putuskan,
    );
    expect(putuskan).toHaveBeenCalledTimes(3);
    expect(hasil.berhasil).toBe(2);
    expect(hasil.gagal).toBe(1);
    expect(hasil.hasil[1]).toEqual({ kunci: 'koreksi-2', nama: 'B', ok: false, pesan: 'Sudah diputus orang lain.' });
  });

  it('antrean kosong menghasilkan ringkasan nol', async () => {
    const hasil = await jalankanMassal([], vi.fn(async () => {}));
    expect(hasil).toEqual({ berhasil: 0, gagal: 0, hasil: [] });
  });
});
