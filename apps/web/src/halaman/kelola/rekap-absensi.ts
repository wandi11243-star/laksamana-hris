import type { BarisRekapAbsensi, StatusRekapAbsensi, TotalRekapAbsensi } from '@laksamana/api';

export const KODE_STATUS: Record<StatusRekapAbsensi, string> = {
  HADIR: 'H', TELAT: 'T', TIDAK_LENGKAP: 'TL', ALFA: 'A', CUTI: 'C',
  PH: 'PH', IZIN: 'I', LIBUR: 'L', BELUM_DIJADWALKAN: '–', AKAN_DATANG: '·', LUAR_MASA: '/',
};

export const LABEL_STATUS: Record<StatusRekapAbsensi, string> = {
  HADIR: 'Hadir', TELAT: 'Telat', TIDAK_LENGKAP: 'Tidak lengkap', ALFA: 'ALFA',
  CUTI: 'Cuti', PH: 'PH', IZIN: 'Izin', LIBUR: 'Libur',
  BELUM_DIJADWALKAN: 'Belum dijadwalkan', AKAN_DATANG: 'Akan datang',
  LUAR_MASA: 'Di luar masa kerja',
};

export const DAFTAR_STATUS = Object.keys(KODE_STATUS) as StatusRekapAbsensi[];

export function jumlahTotal(baris: BarisRekapAbsensi[]): TotalRekapAbsensi {
  const hasil: TotalRekapAbsensi = {
    hadir: 0, telat: 0, tidak_lengkap: 0, alfa: 0, cuti: 0, ph: 0, izin: 0,
    izin_dibayar: 0, izin_tak_dibayar: 0, luar_masa: 0, libur: 0, belum_dijadwalkan: 0, akan_datang: 0, telat_menit: 0,
  };
  for (const b of baris) {
    for (const k of Object.keys(hasil) as (keyof TotalRekapAbsensi)[]) hasil[k] += b.total[k];
  }
  return hasil;
}

export function barisRingkasan(baris: BarisRekapAbsensi[]) {
  return baris.map((b) => ({
    nama: b.nama, divisi: b.divisi, jabatan: b.jabatan ?? '',
    hadir: b.total.hadir, telat: b.total.telat, telat_menit: b.total.telat_menit,
    tidak_lengkap: b.total.tidak_lengkap, alfa: b.total.alfa, cuti: b.total.cuti,
    ph: b.total.ph, izin: b.total.izin, libur: b.total.libur,
    belum_dijadwalkan: b.total.belum_dijadwalkan, akan_datang: b.total.akan_datang,
  }));
}

export function barisHarian(baris: BarisRekapAbsensi[], tanggal: string[]) {
  return baris.map((b) => ({ nama: b.nama, divisi: b.divisi, jabatan: b.jabatan ?? '',
    ...Object.fromEntries(tanggal.map((t) => [t, KODE_STATUS[b.hari[t]?.status ?? 'AKAN_DATANG']])) }));
}
