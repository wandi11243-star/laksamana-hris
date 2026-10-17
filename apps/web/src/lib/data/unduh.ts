import { depStandar, type DepData } from './dep';
import { GalatData, type BerkasData, type ManifesData, type ProgresUnduh } from './tipe';
import { namaCache, verifikasiPenuh } from './verifikasi';

const TUNDA_ULANG = [400, 1200, 2500];

function galatKuota(e: unknown): boolean {
  return (e as { name?: string })?.name === 'QuotaExceededError';
}

async function bacaSemua(res: Response, laporkan: (tambah: number) => void): Promise<ArrayBuffer> {
  const alir = res.body?.getReader();
  if (!alir) {
    const buf = await res.arrayBuffer();
    laporkan(buf.byteLength);
    return buf;
  }
  const potong: Uint8Array[] = [];
  let jumlah = 0;
  for (;;) {
    const { done, value } = await alir.read();
    if (done) break;
    if (value) {
      potong.push(value);
      jumlah += value.length;
      laporkan(value.length);
    }
  }
  const penuh = new Uint8Array(jumlah);
  let geser = 0;
  for (const p of potong) {
    penuh.set(p, geser);
    geser += p.length;
  }
  return penuh.buffer as ArrayBuffer;
}

async function sudahLolos(b: BerkasData, ada: Response | undefined, dep: DepData): Promise<boolean> {
  if (!ada) return false;
  const buf = await ada.arrayBuffer();
  return buf.byteLength === b.ukuran && (await dep.hash(buf.slice(0))) === b.sha256.toLowerCase();
}

async function ambilSah(b: BerkasData, laporkan: (tambah: number) => void, dep: DepData): Promise<{ buf: ArrayBuffer; res: Response }> {
  let terakhir: unknown = null;
  for (let coba = 0; coba <= TUNDA_ULANG.length; coba++) {
    if (coba > 0) await dep.tidur(TUNDA_ULANG[coba - 1] ?? 2500);
    let hitung = 0;
    try {
      const res = await dep.ambil(b.url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Berkas ${b.url} gagal diunduh (${res.status}).`);
      const buf = await bacaSemua(res, (tambah) => {
        hitung += tambah;
        laporkan(tambah);
      });
      if (buf.byteLength === b.ukuran && (await dep.hash(buf.slice(0))) === b.sha256.toLowerCase()) {
        return { buf, res };
      }
      throw new GalatData('rusak', `Berkas ${b.label} rusak. Coba lagi dengan koneksi yang stabil.`);
    } catch (e) {
      laporkan(-hitung);
      if (e instanceof GalatData) throw e;
      terakhir = e;
    }
  }
  if (!dep.daring() || terakhir instanceof TypeError) {
    throw new GalatData('offline', 'Tidak ada koneksi. Sambungkan internet lalu coba lagi.');
  }
  throw terakhir instanceof Error ? terakhir : new Error('Unduhan gagal.');
}

// Download every manifest file into hris-data-r<rev>, skipping files that
// already verify. Progress totals always come from the manifest: nginx gzip
// makes Content-Length the compressed size while the stream is decompressed.
// A file lands in the cache only after its SHA-256 matches (D5).
export async function unduhSemua(m: ManifesData, onProgres?: (p: ProgresUnduh) => void, dep: DepData = depStandar()): Promise<void> {
  if (!dep.cache) throw new GalatData('penuh', 'Penyimpanan tidak tersedia di peramban ini.');
  const cache = await dep.cache.open(namaCache(m.rev));
  const total = m.berkas.reduce((a, b) => a + b.ukuran, 0);
  let selesai = 0;
  const selesaiBerkas: string[] = [];
  const lapor = (urlAktif: string, tambah = 0) => {
    selesai += tambah;
    onProgres?.({ selesaiByte: selesai, totalByte: total, urlAktif, selesaiBerkas: [...selesaiBerkas] });
  };

  for (const b of m.berkas) {
    if (await sudahLolos(b, await cache.match(b.url), dep)) {
      selesaiBerkas.push(b.url);
      lapor(b.url, b.ukuran);
      continue;
    }
    lapor(b.url);
    const { buf, res } = await ambilSah(b, (tambah) => lapor(b.url, tambah), dep);
    try {
      await cache.put(b.url, new Response(buf, { headers: res.headers }));
    } catch (e) {
      if (galatKuota(e)) throw new GalatData('penuh', 'Penyimpanan penuh. Kosongkan ruang lalu coba lagi.');
      throw e;
    }
    selesaiBerkas.push(b.url);
    lapor(b.url);
  }

  const akhir = await verifikasiPenuh(m, dep);
  if (!akhir.lolos) throw new GalatData('rusak', 'Data tidak lengkap setelah diunduh. Coba lagi.');
}
