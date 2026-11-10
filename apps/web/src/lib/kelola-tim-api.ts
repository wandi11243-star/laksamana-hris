import type { DasborTim, JenisDasborTim } from '@laksamana/api';
import { klien } from './api';

export function muatDasborTim(divisi: string, jenis: JenisDasborTim): Promise<DasborTim> {
  const params = new URLSearchParams();
  if (divisi !== '') params.set('divisi', divisi);
  params.set('jenis', jenis);
  return klien.get<DasborTim>(`/hris/kelola/dasbor/tim?${params.toString()}`);
}
