import type { SelRoster } from '../roster-batch';

export interface SelPindah { u: string; d: string }
export interface ValidasiPindah {
  sumber?: SelRoster;
  tujuan?: SelRoster;
  tujuanLibur?: boolean;
  sumberTerkunci?: boolean;
  tujuanTerkunci?: boolean;
  sumberTerlarang?: string;
  tujuanTerlarang?: string;
  bolehKru?: (userId: string) => boolean;
  hanyaPindah?: boolean;
}
export type RencanaPindah =
  | { ok: false; alasan: string }
  | { ok: true; mode: 'pindah' | 'tukar'; sel: Array<[string, SelRoster | null]> };

const key = ({ u, d }: SelPindah) => `${u}|${d}`;

export function rencanakanPindah(sumber: SelPindah, tujuan: SelPindah, v: ValidasiPindah): RencanaPindah {
  if (key(sumber) === key(tujuan)) return { ok: false, alasan: 'Pilih sel lain.' };
  if (!v.sumber) return { ok: false, alasan: 'Sel sumber kosong.' };
  if (v.sumberTerkunci || v.tujuanTerkunci) return { ok: false, alasan: 'Tanggal terkunci.' };
  if (v.sumberTerlarang || v.tujuanTerlarang) return { ok: false, alasan: v.tujuanTerlarang ?? v.sumberTerlarang! };
  if (v.bolehKru && (!v.bolehKru(sumber.u) || !v.bolehKru(tujuan.u))) return { ok: false, alasan: 'Kru bukan bagian Divisi ini.' };
  if (v.tujuan && !v.tujuanLibur && !v.hanyaPindah) {
    return { ok: true, mode: 'tukar', sel: [[key(sumber), v.tujuan], [key(tujuan), v.sumber]] };
  }
  if (v.tujuan && !v.tujuanLibur) return { ok: false, alasan: 'Tujuan harus kosong atau libur.' };
  return { ok: true, mode: 'pindah', sel: [[key(sumber), null], [key(tujuan), v.sumber]] };
}
