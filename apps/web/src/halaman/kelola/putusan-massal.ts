import type { ItemKeputusan } from '../../lib/keputusan';

// Bulk decisions: the inbox has no bulk endpoint, so mass approval and
// rejection reuse the same per-item decision calls as the single-item
// flows, fired one after another. One item's failure never stops the run;
// every item lands in the summary.

export interface HasilSatuan {
  kunci: string;
  nama: string;
  ok: boolean;
  pesan: string;
}

export interface HasilMassal {
  berhasil: number;
  gagal: number;
  hasil: HasilSatuan[];
}

export const kunciItem = (item: ItemKeputusan): string => `${item.jenis}-${item.id}`;

export async function jalankanMassal(
  antrean: ItemKeputusan[],
  putuskan: (item: ItemKeputusan) => Promise<void>,
  lapor?: (selesai: number, total: number) => void,
): Promise<HasilMassal> {
  const hasil: HasilSatuan[] = [];
  for (const [indeks, item] of antrean.entries()) {
    try {
      await putuskan(item);
      hasil.push({ kunci: kunciItem(item), nama: item.nama, ok: true, pesan: '' });
    } catch (e) {
      hasil.push({ kunci: kunciItem(item), nama: item.nama, ok: false, pesan: e instanceof Error ? e.message : 'Gagal menyimpan keputusan.' });
    }
    lapor?.(indeks + 1, antrean.length);
  }
  return {
    berhasil: hasil.filter((h) => h.ok).length,
    gagal: hasil.filter((h) => !h.ok).length,
    hasil,
  };
}
