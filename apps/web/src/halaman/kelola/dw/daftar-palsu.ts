// Test double for the paged DW lists, filtering the overview fixtures.
import { halamanPalsu } from '../../../lib/halaman-palsu';

interface Fixture {
  pekerja: { id: string; nama: string; hp?: string; status: string; divisi: string }[];
  ajuan: { dwId: string; tgl: string; m: string; status: string; hadir: string; divisi: string }[];
  permintaan: { tgl: string; m: string; status: string; divisi: string }[];
  peran: { hrd: number; admin: number; divisi: string[] };
}

export function daftarDwPalsu(url: string, overview: unknown, method = 'GET'): Response | null {
  const data = overview as Fixture;
  const u = new URL(url, 'http://uji');
  const p = u.searchParams;
  if (method !== 'GET' || !p.has('page')) return null;
  const q = (p.get('q') ?? '').toLowerCase();
  const status = (p.get('status') ?? '').split(',').filter(Boolean);
  const milik = (d: string) => data.peran.hrd === 1 || data.peran.admin === 1 || data.peran.divisi.includes(d);
  if (u.pathname.endsWith('/dw/workers')) {
    const divisi = p.get('divisi') ?? '';
    return halamanPalsu(url, data.pekerja.filter((x) => (status.length === 0 || status.includes(x.status))
      && (divisi === '' || x.divisi.split(',').includes(divisi))
      && (x.nama.toLowerCase().includes(q) || (x.hp ?? '').includes(q))));
  }
  if (u.pathname.endsWith('/dw/requests')) {
    return halamanPalsu(url, data.permintaan
      .filter((x) => milik(x.divisi) && (status.length === 0 || status.includes(x.status)))
      .sort((a, b) => a.tgl.localeCompare(b.tgl) || a.m.localeCompare(b.m)));
  }
  if (u.pathname.endsWith('/dw/assignments')) {
    const chip = p.get('chip') ?? '';
    const tgl = p.get('tgl') ?? '';
    const nama = (id: string) => data.pekerja.find((x) => x.id === id)?.nama.toLowerCase() ?? '';
    return halamanPalsu(url, data.ajuan.filter((a) => milik(a.divisi)
      && (tgl === '' || a.tgl === tgl)
      && (status.length === 0 || status.includes(a.status))
      && (chip === '' || (chip === 'HADIR' ? a.status === 'DISETUJUI' && (a.hadir === 'HADIR' || a.hadir === 'TELAT')
        : chip === 'ALFA' ? a.status === 'DISETUJUI' && a.hadir === 'ALFA' : a.status === chip))
      && (q === '' || nama(a.dwId).includes(q))));
  }
  return null;
}
