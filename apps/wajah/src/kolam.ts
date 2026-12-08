import { Worker } from 'node:worker_threads';
import type { ArahPose } from '@laksamana/wajah';
import { GalatFoto, type KodeFoto } from './kesalahan.js';

// One inference at a time per worker (S10): the pool holds WAJAH_WORKER
// workers, each with its own ORT sessions. No queue: when every worker is
// busy the caller gets null and answers 503 `sibuk`.

export interface HasilTugas {
  descriptor: number[];
  arah: ArahPose;
}

export interface Pekerja {
  sibuk: boolean;
  kirim(base64: string): Promise<HasilTugas>;
  tutup(): Promise<void>;
}

interface PesanHasil {
  id: number;
  ok: boolean;
  descriptor?: number[];
  arah?: ArahPose;
  kode?: string;
  pesan?: string;
}

export function lemparUlang(msg: PesanHasil): never {
  const kode = msg.kode ?? '';
  const pesan = msg.pesan ?? 'Gagal memproses foto.';
  if (kode === 'foto_tidak_valid' || kode === 'terlalu_besar' || kode === 'wajah_palsu') {
    throw new GalatFoto(kode as KodeFoto, pesan);
  }
  throw new Error(pesan);
}

export function buatPekerjaNode(modelDir: string, siapMs = 120_000): Promise<Pekerja> {
  const akhir = import.meta.url.endsWith('.ts') ? 'ts' : 'js';
  const w = new Worker(new URL(`./pekerja.${akhir}`, import.meta.url), { workerData: { modelDir } });
  let id = 0;
  const tunggu = new Map<number, { selesai: (h: HasilTugas) => void; gagal: (e: Error) => void }>();
  let siap: ((v: void) => void) | null = null;
  let gagalSiap: ((e: Error) => void) | null = null;
  const janjiSiap = new Promise<void>((s, g) => {
    siap = s;
    gagalSiap = g;
  });
  const timer = setTimeout(() => {
    gagalSiap?.(new Error('Pekerja wajah tidak siap tepat waktu.'));
    void w.terminate();
  }, siapMs);
  w.on('message', (msg: PesanHasil | { siap: true }) => {
    if ('siap' in msg) {
      clearTimeout(timer);
      siap?.();
      return;
    }
    const t = tunggu.get(msg.id);
    if (!t) return;
    tunggu.delete(msg.id);
    if (msg.ok && msg.descriptor && msg.arah) t.selesai({ descriptor: msg.descriptor, arah: msg.arah });
    else {
      try {
        lemparUlang(msg);
      } catch (e) {
        t.gagal(e as Error);
      }
    }
  });
  w.on('error', (e) => {
    gagalSiap?.(e);
    for (const [, t] of tunggu) t.gagal(e);
    tunggu.clear();
  });
  w.on('exit', (kode) => {
    if (kode !== 0) {
      const e = new Error(`Pekerja wajah berhenti (kode ${kode}).`);
      gagalSiap?.(e);
      for (const [, t] of tunggu) t.gagal(e);
      tunggu.clear();
    }
  });
  return janjiSiap.then(() => {
    const p: Pekerja = {
      sibuk: false,
      kirim: (base64) =>
        new Promise<HasilTugas>((selesai, gagal) => {
          id += 1;
          tunggu.set(id, { selesai, gagal });
          w.postMessage({ id, base64 });
        }),
      tutup: async () => {
        await w.terminate();
      },
    };
    return p;
  });
}

export class Kolam {
  private constructor(private pekerja: Pekerja[]) {}

  static async buat(jumlah: number, modelDir: string, buat: typeof buatPekerjaNode = buatPekerjaNode): Promise<Kolam> {
    const daftar: Pekerja[] = [];
    try {
      for (let i = 0; i < jumlah; i++) daftar.push(await buat(modelDir));
    } catch (e) {
      for (const p of daftar) await p.tutup().catch(() => {});
      throw e;
    }
    return new Kolam(daftar);
  }

  get jumlah(): number {
    return this.pekerja.length;
  }

  /** Take an idle worker, or null when all are busy. */
  ambil(): Pekerja | null {
    const bebas = this.pekerja.find((p) => !p.sibuk);
    if (!bebas) return null;
    bebas.sibuk = true;
    return bebas;
  }

  lepas(p: Pekerja): void {
    p.sibuk = false;
  }

  async tutup(): Promise<void> {
    await Promise.all(this.pekerja.map((p) => p.tutup().catch(() => {})));
  }
}
