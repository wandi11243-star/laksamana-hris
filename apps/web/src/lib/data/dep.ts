import type { ManifesData } from './tipe';

// Injectable dependencies so every data module stays testable without a
// real service worker, Cache Storage, or network.
export interface DepData {
  ambil: (url: string, init?: RequestInit) => Promise<Response>;
  cache: CacheStorage | undefined;
  simpan: Storage | undefined;
  gudang: StorageManager | undefined;
  daring: () => boolean;
  tidur: (ms: number) => Promise<void>;
  hash: (data: ArrayBuffer) => Promise<string>;
}

async function hashSubtle(data: ArrayBuffer): Promise<string> {
  const out = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(out)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function depStandar(): DepData {
  return {
    ambil: (url, init) => fetch(url, init),
    cache: typeof caches === 'undefined' ? undefined : caches,
    simpan: typeof localStorage === 'undefined' ? undefined : localStorage,
    gudang: typeof navigator === 'undefined' ? undefined : (navigator.storage ?? undefined),
    daring: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
    tidur: (ms) => new Promise((s) => setTimeout(s, ms)),
    hash: hashSubtle,
  };
}

export function isiDep(sebagian: Partial<DepData> = {}): DepData {
  return { ...depStandar(), ...sebagian };
}

export const KUNCI_MANIFES = 'hris_data_manifest';
export const KUNCI_LOLOS = 'hris_data_lolos';

export function bacaJsonTersimpan(kunci: string, dep: DepData): ManifesData | null {
  try {
    const mentah = dep.simpan?.getItem(kunci);
    if (!mentah) return null;
    const o = JSON.parse(mentah) as Partial<ManifesData>;
    if (typeof o.rev !== 'string' || !Array.isArray(o.berkas)) return null;
    return o as ManifesData;
  } catch {
    return null;
  }
}
