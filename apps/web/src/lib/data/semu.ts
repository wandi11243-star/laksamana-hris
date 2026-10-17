import { vi } from 'vitest';
import { isiDep, type DepData } from './dep';
import type { ManifesData } from './tipe';

// In-memory CacheStorage double keyed by plain URL strings.
// In-memory CacheStorage double keyed by path+query strings. Relative URLs
// resolve against a fixed origin, mirroring absolute Request URLs.
const ASAL_SEMU = 'http://uji';

function kunciSemu(req: string | Request): string {
  const mentah = typeof req === 'string' ? req : req.url;
  try {
    const u = new URL(mentah, ASAL_SEMU);
    return u.pathname + u.search;
  } catch {
    return mentah;
  }
}

export function buatCacheSemu(): CacheStorage {
  const isi = new Map<string, Map<string, Response>>();
  const cacheSemu = {
    keys: async () => [...isi.keys()],
    open: async (nama: string) => {
      let wadah = isi.get(nama);
      if (!wadah) {
        wadah = new Map();
        isi.set(nama, wadah);
      }
      const ambil = wadah;
      return {
        match: async (req: string | Request) => {
          const hit = ambil.get(kunciSemu(req));
          return hit?.clone();
        },
        put: async (req: string | Request, res: Response) => {
          ambil.set(kunciSemu(req), res.clone());
        },
        keys: async () => [...ambil.keys()].map((kunci) => new Request(ASAL_SEMU + kunci)),
        delete: async (req: string | Request) => ambil.delete(kunciSemu(req)),
      };
    },
    delete: async (nama: string) => isi.delete(nama),
    has: async (nama: string) => isi.has(nama),
    match: async (req: string | Request) => {
      for (const wadah of isi.values()) {
        const hit = wadah.get(kunciSemu(req));
        if (hit) return hit.clone();
      }
      return undefined;
    },
  };
  return cacheSemu as unknown as CacheStorage;
}

export function buatSimpanSemu(awal: Record<string, string> = {}): Storage {
  const isi = new Map(Object.entries(awal));
  return {
    getItem: (k: string) => isi.get(k) ?? null,
    setItem: (k: string, v: string) => {
      isi.set(k, v);
    },
    removeItem: (k: string) => {
      isi.delete(k);
    },
    clear: () => isi.clear(),
    key: (i: number) => [...isi.keys()][i] ?? null,
    get length() {
      return isi.size;
    },
  } as Storage;
}

export function buatDep(sebagian: Partial<DepData> = {}): DepData {
  return isiDep({
    ambil: vi.fn(async () => new Response('tidak dipakai', { status: 500 })),
    cache: buatCacheSemu(),
    simpan: buatSimpanSemu(),
    daring: () => true,
    tidur: async () => {},
    ...sebagian,
  });
}

export function responsByte(byte: Uint8Array, status = 200): Response {
  const salin = new Uint8Array(byte);
  return new Response(salin, { status });
}

export async function shaSemu(data: ArrayBuffer): Promise<string> {
  const out = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(out)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function manifesSemu(): Promise<ManifesData> {
  const a = new Uint8Array([1, 2, 3, 4]);
  const b = new Uint8Array([5, 6, 7, 8, 9]);
  return {
    rev: 'abc123def456',
    berkas: [
      { url: '/ort/m.mjs', ukuran: a.length, sha256: await shaSemu(a.buffer as ArrayBuffer), label: 'Mesin pengenal' },
      { url: '/ort/m.wasm', ukuran: b.length, sha256: await shaSemu(b.buffer as ArrayBuffer), label: 'Mesin pengenal' },
    ],
  };
}

export function isiCache(dep: DepData, cache: string, url: string, byte: Uint8Array): Promise<void> {
  return dep.cache!.open(cache).then((c) => c.put(url, responsByte(byte)));
}

// A rev cache in the state lib/data leaves after a verified download:
// both fixture files plus the completion marker.
export async function isiLengkap(dep: DepData, rev: string): Promise<void> {
  await isiCache(dep, 'hris-data-r' + rev, '/ort/m.mjs', new Uint8Array([1, 2, 3, 4]));
  await isiCache(dep, 'hris-data-r' + rev, '/ort/m.wasm', new Uint8Array([5, 6, 7, 8, 9]));
  await dep.cache!.open('hris-data-r' + rev).then((c) => c.put('/__lengkap', new Response('1')));
}
