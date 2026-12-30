// Test double for GET /hris/kelola/direktori: the filtering and paging the
// server does, over the fixtures a test already has.
import type { Karyawan } from '@laksamana/api';
import type { DwPekerja } from '@laksamana/api';
import { kelengkapan, sisaHari } from './kontrak';

export function direktoriPalsu(url: string, karyawan: Karyawan[], pekerja: DwPekerja[] = [], wajah: string[] = [], dwGagal = false): Response {
  const p = new URL(url, 'http://uji').searchParams;
  const cocok = (nama: string) => nama.toLowerCase().includes((p.get('q') ?? '').toLowerCase());
  const statusKerja = p.get('status_kerja') ?? '';
  const divisi = p.get('divisi') ?? '';
  const rows = karyawan.filter((k) => cocok(k.nama) && (statusKerja === '' || k.status_kerja === statusKerja) && (divisi === '' || String(k.divisi?.id) === divisi));
  const dekat = (tgl: string | null, batas: number) => {
    const s = sisaHari(tgl);
    return s !== null && s <= batas;
  };
  const per = {
    lengkapi: rows.filter((k) => kelengkapan(k).kurang.length > 0),
    kontrak: rows.filter((k) => dekat(k.akhir_kontrak, 30)),
    percobaan: rows.filter((k) => k.status_kerja === 'PROBATION' && dekat(k.akhir_percobaan, 14)),
    wajah: rows.filter((k) => !wajah.includes(k.user_id)),
  };
  const jenis = p.get('jenis') ?? 'semua';
  const cepat = (p.get('cepat') ?? '') as keyof typeof per | '';
  const baris = jenis === 'dw' ? [] : cepat === '' ? rows : per[cepat];
  const dwTampil = jenis !== 'karyawan' && cepat === '' && statusKerja === '' && (p.get('saring') ?? '') === '';
  const lingkup = p.get('status') ?? 'aktif';
  const barisDw = dwTampil
    ? pekerja.filter((x) => cocok(x.nama) && (lingkup === 'semua' || (x.status === 'AKTIF') === (lingkup === 'aktif')))
    : [];
  const semua = [...baris.map((k) => ({ karyawan: k, dw: null })), ...barisDw.map((x) => ({ karyawan: null, dw: x }))];
  const ukuran = Number(p.get('per_page') ?? 20);
  const awal = (Number(p.get('page') ?? 1) - 1) * ukuran;
  return new Response(
    JSON.stringify({
      data: semua.slice(awal, awal + ukuran),
      meta: {
        total: semua.length, total_karyawan: baris.length, total_dw: barisDw.length, dw_gagal: dwGagal,
        ringkasan: {
          karyawan_aktif: karyawan.length, dw_aktif: pekerja.filter((x) => x.status === 'AKTIF').length,
          lengkapi: per.lengkapi.length, kontrak: per.kontrak.length, percobaan: per.percobaan.length, wajah: per.wajah.length,
        },
      },
    }),
  );
}
