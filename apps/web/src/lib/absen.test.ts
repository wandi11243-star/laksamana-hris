import { describe, expect, it, vi } from 'vitest';
import { cekWajah, kirimPayload, siapkanPayload, type DepAbsen } from './absen';
import type { PosisiFix } from './lokasi';
import { GalatSidik } from './sidik';

const PIKSEL = { width: 4, height: 4, rgb: new Float32Array(48).fill(128) };
const VIDEO = {} as HTMLVideoElement;

function fix(): PosisiFix {
  return { lat: -6.2, lng: 106.8, akurasi: 10, diambilPada: Date.now() };
}

function dep(): DepAbsen {
  return {
    posisi: async () => fix(),
    foto: async () => ({ base64: 'jpeg-sama', piksel: PIKSEL }),
    sidik: async (foto) => {
      expect(foto).toBe('jpeg-sama');
      return { descriptor: new Array(128).fill(0.2), arah: 'lurus', buktiWajah: 'bukti-x' };
    },
    cek: async () => ({ terdaftar: true, cocok: true }),
    kirim: async () => ({ duplikat: false, punch: {}, wajahTerdaftar: true }) as never,
    model: () => 'sface-2021dec-int8',
  };
}

describe('absen lewat layanan', () => {
  it('payload memakai JPEG yang sama untuk sidik dan foto + membawa bukti', async () => {
    const d = dep();
    const sidik = vi.spyOn(d, 'sidik');
    const p = await siapkanPayload(VIDEO, 'MASUK', '', fix(), d);
    expect(sidik).toHaveBeenCalledWith('jpeg-sama');
    expect(p.foto).toBe('jpeg-sama');
    expect(p.descriptor).toHaveLength(128);
    expect(p.buktiWajah).toBe('bukti-x');
    expect(p.tanpaWajah).toBeUndefined();
  });

  it('layanan mati → tanpa descriptor + penanda S7', async () => {
    const d = dep();
    d.sidik = async () => {
      throw new GalatSidik('layanan_mati', 'layanan_mati', 'mati');
    };
    const p = await siapkanPayload(VIDEO, 'MASUK', '', fix(), d);
    expect(p.descriptor).toEqual([]);
    expect(p.tanpaWajah).toBe(true);
    expect(p.foto).toBe('jpeg-sama');
  });

  it('galat wajah dari layanan diteruskan (bukan S7)', async () => {
    const d = dep();
    d.sidik = async () => {
      throw new GalatSidik('wajah', 'tidak_ada_wajah', 'tak ada wajah');
    };
    await expect(siapkanPayload(VIDEO, 'MASUK', '', fix(), d)).rejects.toMatchObject({ jenis: 'wajah' });
  });

  it('kirim membawa bukti; S7 tidak membawa descriptor/model', async () => {
    const d = dep();
    const kirim = vi.fn(async (_b: Record<string, unknown>) => ({}) as never);
    d.kirim = kirim;
    const p = await siapkanPayload(VIDEO, 'MASUK', 'dinas luar', fix(), d);
    await kirimPayload(p, d);
    const badan = kirim.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(badan.buktiWajah).toBe('bukti-x');
    expect(badan.descriptor).toHaveLength(128);
    expect(badan.alasan).toBe('dinas luar');

    const d2 = dep();
    d2.sidik = async () => {
      throw new GalatSidik('layanan_mati', 'layanan_mati', 'mati');
    };
    const kirim2 = vi.fn(async (_b: Record<string, unknown>) => ({}) as never);
    d2.kirim = kirim2;
    const p2 = await siapkanPayload(VIDEO, 'MASUK', 'lampu mati', fix(), d2);
    await kirimPayload({ ...p2 }, d2);
    const badan2 = kirim2.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(badan2.descriptor).toBeUndefined();
    expect(badan2.model).toBeUndefined();
    expect(badan2.buktiWajah).toBeUndefined();
    expect(badan2.alasan).toBe('lampu mati');
  });

  it('cekWajah ikut mengirim bukti; S7 dilewati tanpa panggil', async () => {
    const d = dep();
    const cek = vi.fn(async (_b: Record<string, unknown>) => ({ terdaftar: true, cocok: true }));
    d.cek = cek as never;
    await cekWajah(new Array(128).fill(0.1), 'sface-2021dec-int8', 'bukti-x', d);
    expect(cek).toHaveBeenCalledWith({ descriptor: expect.any(Array), model: 'sface-2021dec-int8', buktiWajah: 'bukti-x' });
    cek.mockClear();
    await expect(cekWajah([], 'sface-2021dec-int8', undefined, d)).resolves.toBeNull();
    expect(cek).not.toHaveBeenCalled();
  });
});
