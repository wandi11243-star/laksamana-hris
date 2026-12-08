import { createServer, type Server } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decode, encode } from 'jpeg-js';
import { buatAplikasi, type HasilSidikLayanan } from './server.js';
import { verifikasiBukti } from './bukti.js';

// Fixture bebas lisensi dari paket wajah (bukan foto karyawan).
const FIKS = resolve(dirname(fileURLToPath(import.meta.url)), '../../../packages/wajah/src/__fixtures__');
const MODEL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../models');
const RAHASIA = 'rahasia-uji-layanan-32-byte-xxxx';
const KID = 'uji-2026-10';

const bacaB64 = (nama: string): string => readFileSync(resolve(FIKS, nama)).toString('base64');

function jpegAbu(): string {
  const w = 320;
  const h = 320;
  const data = Buffer.alloc(w * h * 4, 128);
  return Buffer.from(encode({ data, width: w, height: h }, 70).data).toString('base64');
}

/** Gabung dua fixture berdampingan: tepat dua wajah untuk uji banyak_wajah. */
function jpegDuaWajah(): string {
  const sk = (nama: string) => {
    const img = decode(readFileSync(resolve(FIKS, nama)));
    const h = 400;
    const w = Math.round((img.width * h) / img.height);
    const keluar = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(img.height - 1, Math.floor((y * img.height) / h));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(img.width - 1, Math.floor((x * img.width) / w));
        const dari = (sy * img.width + sx) * 4;
        const ke = (y * w + x) * 4;
        keluar[ke] = img.data[dari] ?? 0;
        keluar[ke + 1] = img.data[dari + 1] ?? 0;
        keluar[ke + 2] = img.data[dari + 2] ?? 0;
        keluar[ke + 3] = 255;
      }
    }
    return { w, data: keluar };
  };
  const ka = sk('obama-a.jpg');
  const kb = sk('merkel-b.jpg');
  const W = ka.w + kb.w;
  const h = 400;
  const gab = Buffer.alloc(W * h * 4);
  for (let y = 0; y < h; y++) {
    ka.data.copy(gab, y * W * 4, y * ka.w * 4, (y + 1) * ka.w * 4);
    kb.data.copy(gab, (y * W + ka.w) * 4, y * kb.w * 4, (y + 1) * kb.w * 4);
  }
  return Buffer.from(encode({ data: gab, width: W, height: h }, 70).data).toString('base64');
}

interface Jawab {
  status: number;
  badan: Record<string, unknown>;
}

describe('layanan /face', () => {
  describe('pipa nyata (model + fixture)', () => {
    let srv: Server;
    let dasar: string;

    beforeAll(async () => {
      const { buatSidikNode } = await import('./sidik-node.js');
      const sidik = await buatSidikNode(MODEL_DIR);
      srv = createServer(
        buatAplikasi({ sidik, secret: RAHASIA, kid: KID, modelId: 'auraface-v1', rev: 'uji', pekerja: 2, catat: () => {} }),
      );
      await new Promise<void>((s) => srv.listen(0, '127.0.0.1', s));
      const alamat = srv.address();
      dasar = `http://127.0.0.1:${typeof alamat === 'object' && alamat ? alamat.port : 0}`;
    }, 120000);

    afterAll(async () => {
      await new Promise<void>((s) => srv.close(() => s()));
    });

    const panggil = async (badan: unknown): Promise<Jawab> => {
      const res = await fetch(`${dasar}/face/v1/sidik`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(badan),
      });
      return { status: res.status, badan: (await res.json()) as Record<string, unknown> };
    };

    it('satu wajah → 200 + arah + bukti valid', { timeout: 120000 }, async () => {
      const { status, badan } = await panggil({ foto: bacaB64('obama-a.jpg'), model: 'auraface-v1' });
      expect(status).toBe(200);
      expect(badan.arah).toBe('lurus');
      expect(badan.descriptor).toHaveLength(512);
      const payload = verifikasiBukti(String(badan.buktiWajah), RAHASIA, { sekarangDetik: Math.floor(Date.now() / 1000) });
      expect(payload.model).toBe('auraface-v1');
      expect(payload.kid).toBe(KID);
      expect(payload.descriptor).toEqual(badan.descriptor);
      const sha = createHash('sha256').update(readFileSync(resolve(FIKS, 'obama-a.jpg'))).digest('hex');
      expect(payload.fotoSha256).toBe(sha);
    });

    it('dua wajah → banyak_wajah', { timeout: 120000 }, async () => {
      const { status, badan } = await panggil({ foto: jpegDuaWajah(), model: 'auraface-v1' });
      expect(status).toBe(422);
      expect((badan.error as { code: string }).code).toBe('banyak_wajah');
    });

    it('tanpa wajah → tidak_ada_wajah', { timeout: 120000 }, async () => {
      const { status, badan } = await panggil({ foto: jpegAbu(), model: 'auraface-v1' });
      expect(status).toBe(422);
      expect((badan.error as { code: string }).code).toBe('tidak_ada_wajah');
    });
  });

  describe('validasi + galat (sidik stub)', () => {
    let srv: Server;
    let dasar: string;

    const panggil = async (metode: string, path: string, badan?: unknown, mentah?: string): Promise<Jawab> => {
      const isi = mentah ?? (badan === undefined ? undefined : JSON.stringify(badan));
      const res = await fetch(`${dasar}${path}`, {
        method: metode,
        headers: isi === undefined ? {} : { 'Content-Type': 'application/json' },
        body: isi,
      });
      return { status: res.status, badan: (await res.json()) as Record<string, unknown> };
    };

    beforeAll(async () => {
      const sidik = async (jpeg: Buffer): Promise<HasilSidikLayanan> => {
        if (jpeg[0] !== 0xff) throw new Error('BUKAN_JPEG');
        return { descriptor: new Array(128).fill(0.1), arah: 'lurus' };
      };
      srv = createServer(
        buatAplikasi({
          sidik,
          secret: RAHASIA,
          kid: KID,
          modelId: 'auraface-v1',
          rev: 'uji',
          pekerja: 4,
          catat: () => {},
        }),
      );
      await new Promise<void>((s) => srv.listen(0, '127.0.0.1', s));
      const alamat = srv.address();
      dasar = `http://127.0.0.1:${typeof alamat === 'object' && alamat ? alamat.port : 0}`;
    });

    afterAll(async () => {
      await new Promise<void>((s) => srv.close(() => s()));
    });

    it('healthz menjawab ok + model + rev', async () => {
      const { status, badan } = await panggil('GET', '/face/healthz');
      expect(status).toBe(200);
      expect(badan).toMatchObject({ ok: true, model: 'auraface-v1', rev: 'uji' });
    });

    it('rute tak dikenal 404 galat Indonesia', async () => {
      const { status, badan } = await panggil('GET', '/face/tidak-ada');
      expect(status).toBe(404);
      expect((badan.error as { code: string }).code).toBe('tidak_dikenal');
    });

    it('model tak dikenal ditolak', async () => {
      const { status, badan } = await panggil('POST', '/face/v1/sidik', { foto: jpegAbu(), model: 'model-asing' });
      expect(status).toBe(400);
      expect((badan.error as { code: string }).code).toBe('model_tidak_dikenal');
    });

    it('bukan JPEG ditolak', async () => {
      const { status, badan } = await panggil('POST', '/face/v1/sidik', {
        foto: Buffer.from('bukan gambar').toString('base64'),
        model: 'auraface-v1',
      });
      expect(status).toBe(422);
      expect((badan.error as { code: string }).code).toBe('foto_tidak_valid');
    });

    it('foto kosong ditolak', async () => {
      const { status, badan } = await panggil('POST', '/face/v1/sidik', { foto: '', model: 'auraface-v1' });
      expect(status).toBe(422);
      expect((badan.error as { code: string }).code).toBe('foto_tidak_valid');
    });

    it('body di atas 2 MB ditolak', async () => {
      const besar = 'A'.repeat(2 * 1024 * 1024 + 100);
      const { status, badan } = await panggil('POST', '/face/v1/sidik', { foto: besar, model: 'auraface-v1' });
      expect(status).toBe(413);
      expect((badan.error as { code: string }).code).toBe('terlalu_besar');
    });

    it('JSON rusak ditolak', async () => {
      const { status, badan } = await panggil('POST', '/face/v1/sidik', undefined, '{rusak');
      expect(status).toBe(422);
      expect((badan.error as { code: string }).code).toBe('foto_tidak_valid');
    });

    it('sidik stub + bukti bisa diverifikasi', async () => {
      const { status, badan } = await panggil('POST', '/face/v1/sidik', { foto: jpegAbu(), model: 'auraface-v1' });
      expect(status).toBe(200);
      expect(badan.arah).toBe('lurus');
      expect(badan.descriptor).toHaveLength(128);
      const payload = verifikasiBukti(String(badan.buktiWajah), RAHASIA, { sekarangDetik: Math.floor(Date.now() / 1000) });
      expect(payload.model).toBe('auraface-v1');
      expect(payload.kid).toBe(KID);
    });
  });

  describe('pool penuh → antre', () => {
    let srvAntre: Server;
    let urlAntre: string;

    beforeAll(async () => {
      const sidik = async (_jpeg: Buffer): Promise<HasilSidikLayanan> => {
        await new Promise((tunggu) => setTimeout(tunggu, 100));
        return { descriptor: new Array(128).fill(0.1), arah: 'lurus' };
      };
      srvAntre = createServer(
        buatAplikasi({ sidik, secret: RAHASIA, kid: KID, modelId: 'auraface-v1', rev: 'uji', pekerja: 1, catat: () => {} }),
      );
      await new Promise<void>((s) => srvAntre.listen(0, '127.0.0.1', s));
      const alamat = srvAntre.address();
      urlAntre = `http://127.0.0.1:${typeof alamat === 'object' && alamat ? alamat.port : 0}`;
    });

    afterAll(async () => {
      await new Promise<void>((s) => srvAntre.close(() => s()));
    });

    it('lima permintaan serentak dengan satu pekerja semuanya selesai', async () => {
      const badan = JSON.stringify({ foto: jpegAbu(), model: 'auraface-v1' });
      const kirim = () =>
        fetch(`${urlAntre}/face/v1/sidik`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: badan });
      const semua = await Promise.all([kirim(), kirim(), kirim(), kirim(), kirim()]);
      expect(semua.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      await Promise.all(semua.map((r) => r.arrayBuffer()));
    });
  });

  describe('antre terlalu lama → 503', () => {
    let sibuk: Server;
    let urlSibuk: string;

    beforeAll(async () => {
      const sidik = async (_jpeg: Buffer): Promise<HasilSidikLayanan> => {
        await new Promise((tunggu) => setTimeout(tunggu, 800));
        return { descriptor: new Array(128).fill(0.1), arah: 'lurus' };
      };
      sibuk = createServer(
        buatAplikasi({ sidik, secret: RAHASIA, kid: KID, modelId: 'auraface-v1', rev: 'uji', pekerja: 1, tungguMs: 200, catat: () => {} }),
      );
      await new Promise<void>((s) => sibuk.listen(0, '127.0.0.1', s));
      const alamat = sibuk.address();
      urlSibuk = `http://127.0.0.1:${typeof alamat === 'object' && alamat ? alamat.port : 0}`;
    });

    afterAll(async () => {
      await new Promise<void>((s) => sibuk.close(() => s()));
    });

    it('permintaan kedua saat pekerja sibuk mendapat sibuk', async () => {
      const badan = JSON.stringify({ foto: jpegAbu(), model: 'auraface-v1' });
      const kirim = () =>
        fetch(`${urlSibuk}/face/v1/sidik`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: badan });
      const [r1, r2] = await Promise.all([kirim(), kirim()]);
      const kode = [r1.status, r2.status].sort();
      expect(kode).toEqual([200, 503]);
      const yangSibuk = r1.status === 503 ? r1 : r2;
      const yangOk = r1.status === 503 ? r2 : r1;
      const galat = (await yangSibuk.json()) as { error: { code: string } };
      expect(galat.error.code).toBe('sibuk');
      await yangOk.arrayBuffer();
    });
  });

  describe('rate limit → 429', () => {
    let batas: Server;
    let urlBatas: string;

    beforeAll(async () => {
      const sidik = async (_jpeg: Buffer): Promise<HasilSidikLayanan> => ({
        descriptor: new Array(128).fill(0.1),
        arah: 'lurus',
      });
      batas = createServer(
        buatAplikasi({
          sidik,
          secret: RAHASIA,
          kid: KID,
          modelId: 'auraface-v1',
          rev: 'uji',
          pekerja: 4,
          batasMenit: 3,
          jendelaMs: 60_000,
          catat: () => {},
        }),
      );
      await new Promise<void>((s) => batas.listen(0, '127.0.0.1', s));
      const alamat = batas.address();
      urlBatas = `http://127.0.0.1:${typeof alamat === 'object' && alamat ? alamat.port : 0}`;
    });

    afterAll(async () => {
      await new Promise<void>((s) => batas.close(() => s()));
    });

    it('permintaan ke-4 dalam semenit ditolak', async () => {
      const badan = JSON.stringify({ foto: jpegAbu(), model: 'auraface-v1' });
      const kode: number[] = [];
      for (let i = 0; i < 4; i++) {
        const r = await fetch(`${urlBatas}/face/v1/sidik`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: badan,
        });
        kode.push(r.status);
        await r.arrayBuffer();
      }
      expect(kode.slice(0, 3)).toEqual([200, 200, 200]);
      expect(kode[3]).toBe(429);
    });
  });
});
