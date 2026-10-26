export interface PeringatanRosterTarget {
  userId: string;
  tanggal: string;
}

const BULAN: Record<string, string> = {
  jan: '01', januari: '01', feb: '02', februari: '02', mar: '03', maret: '03', apr: '04', april: '04',
  mei: '05', jun: '06', juni: '06', jul: '07', juli: '07', agu: '08', agustus: '08', sep: '09', september: '09',
  okt: '10', oktober: '10', nov: '11', november: '11', des: '12', desember: '12',
};

export function targetPeringatan(teks: string, kru: Array<{ user_id: string; nama: string }>, bulanAktif: string): PeringatanRosterTarget | null {
  const nama = kru.find((item) => {
    const escaped = item.nama.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^\\p{L}])${escaped}([^\\p{L}]|$)`, 'iu').test(teks);
  });
  if (!nama) return null;
  const iso = teks.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return { userId: nama.user_id, tanggal: `${iso[1]}-${iso[2]}-${iso[3]}` };
  const tanggal = teks.match(/\b(\d{1,2})\s+([\p{L}]+)(?:\s+(20\d{2}))?\b/iu);
  if (!tanggal) return null;
  const nomorBulan = BULAN[(tanggal[2] ?? '').toLocaleLowerCase('id-ID')];
  if (!nomorBulan) return null;
  const hari = String(Number(tanggal[1])).padStart(2, '0');
  return { userId: nama.user_id, tanggal: `${tanggal[3] ?? bulanAktif.slice(0, 4)}-${nomorBulan}-${hari}` };
}
