import type { DepData } from './dep';
import type { ManifesData } from './tipe';

export function namaCache(rev: string): string {
  return `hris-data-r${rev}`;
}

export function daftarCacheData(dep: DepData): Promise<string[]> {
  if (!dep.cache) return Promise.resolve([]);
  return dep.cache.keys().then((semua) => semua.filter((k) => k.startsWith('hris-data-r')));
}

// Quick gate (D11): every file present in the rev cache with the manifest
// size. No hashing here; full SHA-256 runs after download, copy, or recheck.
export async function cekCepat(m: ManifesData, dep: DepData): Promise<{ siap: boolean; hilang: string[] }> {
  const hilang: string[] = [];
  const cache = dep.cache ? await dep.cache.open(namaCache(m.rev)) : undefined;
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
