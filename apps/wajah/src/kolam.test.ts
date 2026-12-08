import { describe, expect, it } from 'vitest';
import { GalatFoto } from './kesalahan.js';
import { Kolam, lemparUlang, type Pekerja } from './kolam.js';

// Pool logic with fake workers: no models, fully deterministic.

function pekerjaPalsu(lambatMs = 0): Pekerja {
  return {
    sibuk: false,
    kirim: async (base64) => {
      if (lambatMs > 0) await new Promise((t) => setTimeout(t, lambatMs));
      return { descriptor: [base64.length], arah: 'lurus' };
    },
    tutup: async () => {},
  };
}

describe('Kolam', () => {
  it('memberi pekerja bebas, null saat semua sibuk, lalu bebas lagi', async () => {
    const kolam = await Kolam.buat(2, 'tak-dipakai', async () => pekerjaPalsu());
    expect(kolam.jumlah).toBe(2);
    const a = kolam.ambil();
    const b = kolam.ambil();
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(kolam.ambil()).toBeNull();
    kolam.lepas(a!);
    expect(kolam.ambil()).toBe(a);
    await kolam.tutup();
  });

  it('gagal start menutup pekerja yang sudah jadi', async () => {
    let tutup = 0;
    let n = 0;
    await expect(
      Kolam.buat(3, 'tak-dipakai', async () => {
        n += 1;
        if (n === 3) throw new Error('model rusak');
        return { ...pekerjaPalsu(), tutup: async () => { tutup += 1; } };
      }),
    ).rejects.toThrow('model rusak');
    expect(tutup).toBe(2);
  });
});

describe('lemparUlang', () => {
  it('wajah_palsu dari pekerja tetap GalatFoto 422, bukan galat server', () => {
    let e: unknown;
    try {
      lemparUlang({ id: 1, ok: false, kode: 'wajah_palsu', pesan: 'palsu' });
    } catch (x) {
      e = x;
    }
    expect(e).toBeInstanceOf(GalatFoto);
    expect((e as GalatFoto).status).toBe(422);
  });
});
