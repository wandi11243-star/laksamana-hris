import { describe, expect, it, vi } from 'vitest';
import {
  fotoSatuPose,
  kirimPendaftaran,
  lengkapiWajah,
  type DepDaftar,
  type FotoPose,
} from './daftar';

const PIKSEL = { width: 4, height: 4, rgb: new Float32Array(48).fill(128) };

function dep(arah: 'lurus' | 'kiri' | 'kanan' = 'lurus'): DepDaftar {
  return {
    foto: async () => ({ base64: 'foto', piksel: PIKSEL }),
    sidik: async () => ({ descriptor: new Array(128).fill(0.2), arah, buktiWajah: `bukti-${arah}` }),
    kirim: async () => ({}),
    tambah: async () => ({ user_id: 'u1', jumlah_descriptor: 2 }),
    model: () => 'sface-2021dec-int8',
  };
}

const VIDEO = {} as HTMLVideoElement;

describe('daftar tiga pose', () => {
  it('pose tepat lolos, salah arah diminta ulang', async () => {
    const foto = await fotoSatuPose(VIDEO, 'kiri', dep('kiri'));
    expect(foto.descriptor).toHaveLength(128);
    expect(foto.buktiWajah).toBe('bukti-kiri');
    await expect(fotoSatuPose(VIDEO, 'kiri', dep('kanan'))).rejects.toThrow(/menoleh kiri/);
  });

  it('arah dibaca dari respons server', async () => {
    const d = dep('kanan');
    const sidik = vi.spyOn(d, 'sidik');
    const foto = await fotoSatuPose(VIDEO, 'kanan', d);
    expect(sidik).toHaveBeenCalledWith('foto');
    expect(foto.descriptor).toHaveLength(128);
  });

  it('kirim membawa descriptors, descriptor, foto lurus, dan array bukti', async () => {
    const d = dep();
    const tiga: [FotoPose, FotoPose, FotoPose] = [
      { descriptor: new Array(128).fill(0.1), base64: 'lurus', buktiWajah: 'b1' },
      { descriptor: new Array(128).fill(0.2), base64: 'kiri', buktiWajah: 'b2' },
      { descriptor: new Array(128).fill(0.3), base64: 'kanan', buktiWajah: 'b3' },
    ];
    const kirim = vi.fn(async (_b: Record<string, unknown>) => ({}));
    d.kirim = kirim;
    await kirimPendaftaran(tiga, true, d);
    expect(kirim).toHaveBeenCalledTimes(1);
    const badan = (kirim.mock.calls[0]?.[0] ?? {}) as Record<string, unknown>;
    expect(badan.consent).toBe(true);
    expect(badan.model).toBe('sface-2021dec-int8');
    expect(badan.foto).toBe('lurus');
    expect(badan.descriptor).toEqual(new Array(128).fill(0.1));
    expect(badan.descriptors).toHaveLength(3);
    expect(badan.buktiWajah).toEqual(['b1', 'b2', 'b3']);
    await expect(kirimPendaftaran(tiga, false, d)).rejects.toThrow(/persetujuan/);
  });

  it('lengkapi memakai endpoint tambah dengan descriptor + satu bukti', async () => {
    const d = dep('lurus');
    const tambah = vi.fn(async (_b: Record<string, unknown>) => ({ user_id: 'u1', jumlah_descriptor: 3 }));
    d.tambah = tambah;
    const hasil = await lengkapiWajah(VIDEO, d);
    expect(hasil).toEqual({ user_id: 'u1', jumlah_descriptor: 3 });
    const badan = (tambah.mock.calls[0]?.[0] ?? {}) as Record<string, unknown>;
    expect(badan.model).toBe('sface-2021dec-int8');
    expect(badan.descriptor).toHaveLength(128);
    expect(badan.buktiWajah).toBe('bukti-lurus');
  });
});
