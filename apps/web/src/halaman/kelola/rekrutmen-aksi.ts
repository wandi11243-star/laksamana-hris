import { klien } from '../../lib/api';
import type { TahapLamaran } from '@laksamana/api';

export function pindahTahapLamaran(
  id: string,
  tahap: TahapLamaran,
  berubah: number,
  extra: Record<string, unknown> = {},
): Promise<void> {
  return klien.post(`/hris/lamaran/${id}/tahap`, {
    tahap,
    berubah,
    ...extra,
  });
}
