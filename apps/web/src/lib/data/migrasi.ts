import { depStandar, type DepData } from './dep';
import { GalatData, type ManifesData } from './tipe';
import { daftarCacheData, namaCache, verifikasiPenuh } from './verifikasi';

const BATAS_SEMPIT = 60_000_000;

// First-run migration (D10): reuse identical bytes the old Workbox precache
// already downloaded (entries carry ?__WB_REVISION__). Every copied file is
// hash-verified before it lands in the versioned cache.
export async function salinDariWorkboxLama(
  m: ManifesData,
  dep: DepData = depStandar(),
): Promise<{ disalin: string[] }> {
  const disalin: string[] = [];
  if (!dep.cache) return { disalin };
  const tujuan = await dep.cache.open(namaCache(m.rev));
  const semua = await dep.cache.keys();
  for (const nama of semua.filter((k) => k.startsWith('workbox-precache'))) {
    const asal = await dep.cache.open(nama);
    const daftar = await asal.keys();
    for (const b of m.berkas) {
      if (disalin.includes(b.url)) continue;
      const cocok = daftar.find((r) => {
        const u = new URL(r.url, 'http://asal');
        return u.pathname === b.url;
      });
      if (!cocok) continue;
      const res = await asal.match(cocok);
      if (!res) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength !== b.ukuran) continue;
      if ((await dep.hash(buf.slice(0))) !== b.sha256.toLowerCase()) continue;
      await tujuan.put(b.url, new Response(buf, { headers: res.headers }));
      disalin.push(b.url);
    }
  }
  return { disalin };
}

// Version switch (D8): drop every other hris-data-r* cache, but only after
// the new revision fully verifies. The old data keeps serving until then.
export async function gantiVersi(m: ManifesData, dep: DepData = depStandar()): Promise<string[]> {
  const akhir = await verifikasiPenuh(m, dep);
  if (!akhir.lolos) throw new GalatData('rusak', 'Data baru belum lengkap. Data lama tetap dipakai.');
  const hapus: string[] = [];
  for (const nama of await daftarCacheData(dep)) {
    if (nama === namaCache(m.rev)) continue;
    if (await dep.cache?.delete(nama)) hapus.push(nama);
  }
  return hapus;
}

// Storage request (D7): ask for persistence before downloading, then warn
// when less than ~60 MB remains.
export async function siapkanPenyimpanan(
  dep: DepData = depStandar(),
): Promise<{ persisten: boolean; sisaByte: number | null; sempit: boolean }> {
  if (!dep.gudang) return { persisten: false, sisaByte: null, sempit: false };
  const persisten = await dep.gudang.persist().catch(() => false);
  let sisaByte: number | null = null;
  try {
    const kira = await dep.gudang.estimate();
    if (typeof kira.quota === 'number' && typeof kira.usage === 'number') sisaByte = kira.quota - kira.usage;
  } catch {
    sisaByte = null;
  }
  return { persisten, sisaByte, sempit: sisaByte !== null && sisaByte < BATAS_SEMPIT };
}
