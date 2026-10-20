import { describe, expect, it, vi } from 'vitest';
import {
  blokKerja,
  cekWajah,
  jamBlok,
  kirimPayload,
  pasanganBlok,
  pulangTerlewat,
  siapkanPayload,
  type DepAbsen,
} from './absen';
import type { PunchItem, TodayResponse } from '@laksamana/api';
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

describe('absen lewat layanan', () => {  it('payload memakai JPEG yang sama untuk sidik dan foto + membawa bukti', async () => {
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

// ADR-0012 J4: a SPLIT shift has two blocks; closing block 1 must move the
// screen to block 2 instead of ending the day.
const shiftSplit: TodayResponse['shift'] = {
  kode: 'SPLIT',
  mulai: '11:00',
  selesai: '23:00',
  lintas_hari: false,
  sumber: 'JADWAL',
  libur: 0,
  blok: [{ mulai: '11:00', selesai: '15:00' }, { mulai: '18:00', selesai: '23:00' }],
};
const shiftBiasa: TodayResponse['shift'] = {
  kode: 'PAGI',
  mulai: '08:00',
  selesai: '16:00',
  lintas_hari: false,
  sumber: 'JADWAL',
  libur: 0,
  blok: [],
};

function ketukan(blok: number, arah: 'MASUK' | 'PULANG', jam: string, status: PunchItem['status'] = 'VALID'): PunchItem {
  const [h = 0, m = 0] = jam.split(':').map(Number);
  return {
    id: `${arah}-${blok}`,
    user_id: 'u1',
    nama: 'Kru',
    divisi: 'Bar',
    tanggal_kerja: '2026-10-21',
    arah,
    blok,
    waktu: (h * 60 + m) * 60000,
    jam,
    lokasi_id: null,
    jarak_m: 0,
    dalam_area: true,
    shift_kode: 'SPLIT',
    shift_mulai: '',
    shift_selesai: '',
    lintas_hari: false,
    shift_sumber: 'JADWAL',
    dalam_shift: true,
    skor_wajah: 0,
    wajah_ok: true,
    status,
    alasan_antrean: [],
    alasan_kru: '',
    diputus_oleh: '',
    diputus_at: 0,
    nota: '',
    berubah: 1,
    ada_foto: false,
    foto_url: null,
  };
}

describe('blok shift di layar absen', () => {
  it('jamBlok memakai jam blok, shift biasa memakai jam sel', () => {
    expect(jamBlok(shiftSplit, 1)).toEqual({ mulai: '11:00', selesai: '15:00' });
    expect(jamBlok(shiftSplit, 2)).toEqual({ mulai: '18:00', selesai: '23:00' });
    expect(jamBlok(shiftBiasa, 2)).toEqual({ mulai: '08:00', selesai: '16:00' });
    expect(jamBlok(null, 1)).toBeNull();
  });

  it('pasangan blok mengabaikan DITOLAK dan memakai ketukan terbaru', () => {
    const p = pasanganBlok(
      [
        ketukan(1, 'MASUK', '11:02'),
        ketukan(1, 'PULANG', '15:05', 'DITOLAK'),
        ketukan(1, 'PULANG', '15:09'),
        ketukan(2, 'MASUK', '18:01'),
      ],
      1,
    );
    expect(p.masuk?.jam).toBe('11:02');
    expect(p.pulang?.jam).toBe('15:09');
  });

  it('blok 1 terbuka tetap blok 1; setelah pulang pindah ke blok 2', () => {
    const m1 = ketukan(1, 'MASUK', '11:02');
    expect(blokKerja(shiftSplit, 1, [m1])).toEqual({ blok: 1, selesai: false });
    const p1 = ketukan(1, 'PULANG', '15:03');
    expect(blokKerja(shiftSplit, 1, [m1, p1])).toEqual({ blok: 2, selesai: false });
    const m2 = ketukan(2, 'MASUK', '18:01');
    const p2 = ketukan(2, 'PULANG', '23:02');
    expect(blokKerja(shiftSplit, 2, [m1, p1, m2, p2])).toEqual({ blok: 2, selesai: true });
  });

  it('shift biasa selalu blok 1 dan tidak pernah "selesai"', () => {
    expect(blokKerja(shiftBiasa, 1, [ketukan(1, 'MASUK', '08:00'), ketukan(1, 'PULANG', '16:00')])).toEqual({
      blok: 1,
      selesai: false,
    });
  });

  it('pulang terlewat hanya saat blok berikutnya sudah masuk', () => {
    const m1 = ketukan(1, 'MASUK', '11:02');
    expect(pulangTerlewat([m1], 1)).toBe(false);
    expect(pulangTerlewat([m1, ketukan(2, 'MASUK', '18:01')], 1)).toBe(true);
    expect(pulangTerlewat([m1, ketukan(1, 'PULANG', '15:00'), ketukan(2, 'MASUK', '18:01')], 1)).toBe(false);
  });
});
