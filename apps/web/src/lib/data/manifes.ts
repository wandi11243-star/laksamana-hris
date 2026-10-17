import { depStandar, KUNCI_LOLOS, KUNCI_MANIFES, bacaJsonTersimpan, type DepData } from './dep';
import { GalatData, type ManifesData } from './tipe';

function wujudManifes(o: unknown): o is ManifesData {
  if (typeof o !== 'object' || o === null) return false;
  const m = o as Partial<ManifesData>;
  if (typeof m.rev !== 'string' || m.rev === '' || !Array.isArray(m.berkas) || m.berkas.length === 0) return false;
  return m.berkas.every(
    (b) =>
      typeof b?.url === 'string' &&
      typeof b?.ukuran === 'number' &&
      typeof b?.sha256 === 'string' &&
      typeof b?.label === 'string',
  );
}

// Fresh manifest wins; a stored copy is the offline fallback (D11).
export async function muatManifes(dep: DepData = depStandar()): Promise<ManifesData> {
  try {
    const res = await dep.ambil('/data-manifest.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`Manifes data tidak bisa dimuat (${res.status}).`);
    const o: unknown = await res.json();
    if (!wujudManifes(o)) throw new Error('Manifes data rusak.');
    dep.simpan?.setItem(KUNCI_MANIFES, JSON.stringify(o));
    return o;
  } catch (e) {
    const simpan = bacaJsonTersimpan(KUNCI_MANIFES, dep);
    if (simpan) return simpan;
    // A failed fetch is a connection problem even when the OS still
    // reports itself online (captive portal, dead server, airplane Wi-Fi).
    if (e instanceof TypeError || !dep.daring()) {
      throw new GalatData('offline', 'Tidak ada koneksi. Sambungkan internet untuk memuat data aplikasi.');
    }
    throw e instanceof Error ? e : new Error('Manifes data tidak bisa dimuat.');
  }
}

export function simpanLolos(m: ManifesData, dep: DepData): void {
  dep.simpan?.setItem(KUNCI_LOLOS, JSON.stringify(m));
}

export function bacaLolos(dep: DepData): ManifesData | null {
  return bacaJsonTersimpan(KUNCI_LOLOS, dep);
}
