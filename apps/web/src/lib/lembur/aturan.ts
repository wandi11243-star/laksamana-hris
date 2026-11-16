// Overtime rules shown before a filing leaves the phone. Every business number
// arrives as an argument from the server settings; the server validates again
// and owns the queue.

export interface MasukLembur {
  mulai: string; // HH:MM
  selesai: string; // HH:MM, same day
  /** Kepala sudah memberi persetujuan awal sebelum lembur dikerjakan. */
  praSetuju?: boolean;
  /** Tanggalnya merah: a NASIONAL or PERUSAHAAN calendar row (CUTI_BERSAMA does not count). */
  tanggalMerah?: boolean;
  /** Kru menyatakan HR sudah memberi dispensasi untuk tanggal merah ini. */
  dispensasi?: boolean;
}

export interface HasilLembur {
  jam: number;
  ditolakAlasan?: string;
}

// Same rounding as HrisLemburService::jamDari, so the preview matches the pay.
export function hitungJamLembur(mulai: string, selesai: string): number {
  const keMenit = (v: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
    if (!m) return null;
    const jam = Number(m[1]);
    const menit = Number(m[2]);
    if (jam > 23 || menit > 59) return null;
    return jam * 60 + menit;
  };
  const a = keMenit(mulai);
  const b = keMenit(selesai);
  if (a === null || b === null || b <= a) return 0;
  return Math.round(((b - a) / 60) * 100) / 100;
}

/** Red dates for the overtime gate: NASIONAL and PERUSAHAAN rows. CUTI_BERSAMA is a normal day for overtime, as on the server. */
export function tanggalMerahDariKalender(baris: ReadonlyArray<{ tanggal: string; jenis?: string }>): Set<string> {
  return new Set(baris.filter((h) => h.jenis !== 'CUTI_BERSAMA').map((h) => h.tanggal));
}

export function validasiLembur(masuk: MasukLembur, maksJamHari: number): HasilLembur {
  const jam = hitungJamLembur(masuk.mulai, masuk.selesai);
  if (jam <= 0) return { jam, ditolakAlasan: 'Jam selesai harus setelah jam mulai (format JJ:MM).' };
  if (jam > maksJamHari) return { jam, ditolakAlasan: `Maks lembur ${maksJamHari} jam per hari; pengajuan ini ${jam} jam.` };
  if (!masuk.praSetuju) return { jam, ditolakAlasan: 'Lembur butuh persetujuan awal kepala divisi dulu.' };
  if (masuk.tanggalMerah && !masuk.dispensasi) {
    return { jam, ditolakAlasan: 'Tanggal merah butuh dispensasi dari HR.' };
  }
  return { jam };
}

export type StatusLembur = 'menunggu-kepala' | 'menunggu-hr' | 'disetujui' | 'ditolak';

export interface PengajuanLembur {
  id: string;
  tanggal: string;
  mulai: string;
  selesai: string;
  jam: number;
  nominal: number;
  alasan: string;
  oleh: string;
  status: StatusLembur;
  bulan: string;
  /** HR dispensation for a red date was recorded on this filing. */
  dispensasi?: boolean;
}

function bulanKeAngka(bulan: string): number | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(bulan);
  if (!m) return null;
  return Number(m[1]) * 12 + Number(m[2]);
}

// Overtime-leave expiry: only hours earned within the last `berlakuBulan` run
// months (counting the reference month) stay usable, so the crew screen never
// hoards old hours.
export function jamLemburAktif(
  items: Pick<PengajuanLembur, 'bulan' | 'jam' | 'status'>[],
  berlakuBulan: number,
  bulanAcuan: string,
): number {
  const acuan = bulanKeAngka(bulanAcuan);
  if (acuan === null || !(berlakuBulan >= 1)) return 0;
  return items
    .filter((i) => i.status !== 'ditolak')
    .filter((i) => {
      const b = bulanKeAngka(i.bulan);
      return b !== null && b <= acuan && acuan - b < Math.floor(berlakuBulan);
    })
    .reduce((a, i) => a + i.jam, 0);
}
