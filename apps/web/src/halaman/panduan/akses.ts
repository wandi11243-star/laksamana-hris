import type { TodayResponse } from '@laksamana/api';
import { adalahDw, ruteBolehDw } from '../../lib/akun-dw';
import { tertutup } from '../../lib/halaman-akses';
import type { BabPanduan, PeranPanduan, SeksiPanduan } from './tipe';

// The guide a signed-in person reads: only their roles, and only sections
// about pages their account can open. The rules mirror the Kelola shell
// (komponen/TataLetakKelola) and Kelola Akses closures.

export function peranSaya(today: TodayResponse): PeranPanduan[] {
  if (adalahDw(today)) return ['dw'];
  const peran: PeranPanduan[] = ['kru'];
  if (today.lingkup === 'divisi') peran.push('kepala');
  if (today.bolehKelola || today.bolehFinance || today.lingkup === 'semua') peran.push('hr');
  return peran;
}

function bolehKelolaRute(jalur: string, today: TodayResponse): boolean {
  if (today.bolehKelola) return true;
  const di = (r: string) => jalur === r || jalur.startsWith(`${r}/`);
  if (today.bolehFinance) return di('/kelola/payroll/run') || di('/kelola/payroll/laporan') || di('/kelola/payroll/slip');
  if (today.lingkup === 'semua') return di('/kelola/rekrutmen');
  if (today.lingkup === 'divisi') return di('/kelola/roster');
  return false;
}

export function bolehRute(rute: string, today: TodayResponse): boolean {
  const jalur = rute.split('?')[0] ?? rute;
  if (jalur === '/masuk') return true;
  if (tertutup(jalur, today.halamanDitutup)) return false;
  if (adalahDw(today)) return ruteBolehDw(jalur);
  if (jalur === '/kelola' || jalur.startsWith('/kelola/')) return bolehKelolaRute(jalur, today);
  return jalur !== '/jadwal-saya' && jalur !== '/upah-saya';
}

export function panduanUntuk(daftar: BabPanduan[], today: TodayResponse): { daftar: BabPanduan[]; peran: PeranPanduan[] } {
  const peran = peranSaya(today);
  const milikku = (p: PeranPanduan[]) => p.some((x) => peran.includes(x));
  const saring = (s: SeksiPanduan): SeksiPanduan | null => {
    if (!milikku(s.peran)) return null;
    const rute = s.rute?.filter((r) => bolehRute(r, today));
    // A section about pages that are all out of reach is dropped.
    if (s.rute && s.rute.length > 0 && rute?.length === 0) return null;
    return {
      ...s,
      peran: s.peran.filter((x) => peran.includes(x)),
      rute,
      gambar: s.gambar?.filter((g) => !g.rute || bolehRute(g.rute, today)),
      faq: s.faq?.filter((f) => !f.peran || milikku(f.peran)),
    };
  };
  const hasil = daftar
    .map((b) => ({ ...b, peran: b.peran.filter((x) => peran.includes(x)), seksi: b.seksi.map(saring).filter((s): s is SeksiPanduan => s !== null) }))
    .filter((b) => b.seksi.length > 0 && b.peran.length > 0);
  return { daftar: hasil, peran };
}
