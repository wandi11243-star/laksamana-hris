import type { DepData } from './dep';
import type { ManifesData } from './tipe';

export function namaCache(rev: string): string {
  return `hris-data-r${rev}`;
}

// Written into a rev cache only after every file passed SHA-256. The
// service worker and the quick gate ignore a rev cache without it, so a
// half-downloaded update never mixes ORT files of two versions (D8).
export const PENANDA_LENGKAP = '/__lengkap';

export async function tandaiLengkap(rev: string, dep: DepData): Promise<void> {
  const cache = await dep.cache?.open(namaCache(rev));
  await cache?.put(PENANDA_LENGKAP, new Response('1'));
}

export function daftarCacheData(dep: DepData): Promise<string[]> {
  if (!dep.cache) return Promise.resolve([]);
  return dep.cache.keys().then((semua) => semua.filter((k) => k.startsWith('hris-data-r')));
}

// Quick gate (D11): the rev cache is marked complete and every file is
// present with the manifest size. No hashing here; full SHA-256 runs after
// download, copy, or recheck.
export async function cekCepat(m: ManifesData, dep: DepData): Promise<{ siap: boolean; hilang: string[] }> {
  const hilang: string[] = [];
  const cache = dep.cache ? await dep.cache.open(namaCache(m.rev)) : undefined;
  if (!(await cache?.match(PENANDA_LENGKAP))) hilang.push(PENANDA_LENGKAP);
  for (const b of m.berkas) {
    const res = await cache?.match(b.url);
    const ukuran = res ? (await res.blob()).size : -1;
    if (ukuran !== b.ukuran) hilang.push(b.url);
  }
  return { siap: hilang.length === 0, hilang };
}

// Full gate (D5): size plus SHA-256 over the cached bytes.
export async function verifikasiPenuh(m: ManifesData, dep: DepData): Promise<{ lolos: boolean; rusak: string[] }> {
  const rusak: string[] = [];
  const cache = dep.cache ? await dep.cache.open(namaCache(m.rev)) : undefined;
  for (const b of m.berkas) {
    const res = await cache?.match(b.url);
    if (!res) {
      rusak.push(b.url);
      continue;
    }
    const buf = await res.arrayBuffer();
    const jumlah = buf.byteLength;
    const hash = await dep.hash(buf.slice(0));
    if (jumlah !== b.ukuran || hash !== b.sha256.toLowerCase()) rusak.push(b.url);
  }
  return { lolos: rusak.length === 0, rusak };
}
