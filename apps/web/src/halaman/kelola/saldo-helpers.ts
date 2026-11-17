import type { ImporMutasiItem, MutasiItem, SaldoRow } from '@laksamana/api';
import { saringTeks } from '../../lib/saring';
import { hariIniWib, selisihHariWib } from '../../lib/tanggal-wib';

// Pure helpers for the Kelola Saldo screen (no fetch, no JSX).
// Mirrors Rekap's rekap-absensi.ts so logic stays testable.

export type KunciUrutSaldo = 'nama' | 'cuti' | 'ph' | 'hangus';

export function kedaluwarsaTerdekat(baris: SaldoRow): string | null {
  const tanggal: string[] = [];
  for (const h of baris.PH.hangus_dekat) {
    const t = h.kedaluwarsa ?? h.tanggal;
    if (t !== '') tanggal.push(t);
  }
  if (tanggal.length === 0) return null;
  tanggal.sort();
  return tanggal[0] ?? null;
}

export function hitungHangusDekat(baris: SaldoRow, ambangHari = 14, kini?: string): SaldoRow['PH']['hangus_dekat'] {
  const today = kini ?? hariIniWib();
  return baris.PH.hangus_dekat.filter((h) => {
    const t = h.kedaluwarsa ?? h.tanggal;
    if (!t) return false;
    const sisa = selisihHariWib(today, t);
    return sisa >= 0 && sisa <= ambangHari;
  });
}

// Satu himpunan tersaring untuk badge, label, dan ekspor ringkasan:
// `daftar` dan `terdekat` berasal dari filter yang sama (0..ambang hari WIB)
// supaya ketiganya tidak pernah berbeda hitungan.
export function hitunganHangus(
  baris: SaldoRow,
  ambangHari = 14,
  kini?: string,
): { daftar: SaldoRow['PH']['hangus_dekat']; terdekat: string | null } {
  const daftar = hitungHangusDekat(baris, ambangHari, kini);
  const tanggal: string[] = [];
  for (const h of daftar) {
    const t = h.kedaluwarsa ?? h.tanggal;
    if (t !== '') tanggal.push(t);
  }
  if (tanggal.length === 0) return { daftar, terdekat: null };
  tanggal.sort();
  return { daftar, terdekat: tanggal[0] ?? null };
}

// Days until the nearest PH expiry inside the warning window; null when none.
export function sisaHariHangus(baris: SaldoRow, ambangHari = 14, kini?: string): number | null {
  const { terdekat } = hitunganHangus(baris, ambangHari, kini);
  if (terdekat === null) return null;
  return selisihHariWib(kini ?? hariIniWib(), terdekat);
}

export function labelSisaHari(sisa: number): string {
  return sisa === 0 ? 'Hangus hari ini' : `Hangus ${sisa} hari lagi`;
}

// Awalan kutip satu menonaktifkan rumus spreadsheet (=, +, -, @, tab/CR)
// tanpa menghapus data asli HR.
export function selBersih(nilai: string): string {
  if (nilai === '') return nilai;
  const awal = nilai[0];
  if (awal === '=' || awal === '+' || awal === '-' || awal === '@' || awal === '\t' || awal === '\r' || awal === '\n') {
    return `'${nilai}`;
  }
  return nilai;
}

export function filterSaldo(baris: SaldoRow[], q: string): SaldoRow[] {
  return saringTeks(baris, q, (r) => `${r.nama} ${r.user_id}`);
}

// Keeps only people with at least one PH expiring inside the warning window.
export function filterHangus(baris: SaldoRow[], ambangHari = 14, kini?: string): SaldoRow[] {
  return baris.filter((r) => hitungHangusDekat(r, ambangHari, kini).length > 0);
}

// Keeps rows whose person belongs to `divisi` ('' = no filter). The division
// comes from the roster directory (id -> divisi), not from the balance row.
export function filterDivisi(baris: SaldoRow[], divisi: string, divisiPer: ReadonlyMap<string, string>): SaldoRow[] {
  if (divisi === '') return baris;
  return baris.filter((r) => divisiPer.get(r.user_id) === divisi);
}

export interface TotalSaldo {
  orang: number;
  cuti: number;
  ph: number;
  hangus: number;
}

export function totalSaldo(baris: SaldoRow[], ambangHari = 14, kini?: string): TotalSaldo {
  let cuti = 0;
  let ph = 0;
  let hangus = 0;
  for (const r of baris) {
    cuti += r.CUTI.saldo;
    ph += r.PH.saldo;
    if (hitungHangusDekat(r, ambangHari, kini).length > 0) hangus++;
  }
  return { orang: baris.length, cuti, ph, hangus };
}

export function filterMutasi(mutasi: MutasiItem[], jenis: '' | 'CUTI' | 'PH'): MutasiItem[] {
  if (jenis === '') return mutasi;
  return mutasi.filter((m) => m.jenis === jenis);
}

export function urutSaldo(baris: SaldoRow[], kunci: KunciUrutSaldo, arah: 1 | -1): SaldoRow[] {
  return [...baris].sort((a, b) => {
    if (kunci === 'nama') return a.nama.localeCompare(b.nama, 'id') * arah;
    if (kunci === 'cuti') return (a.CUTI.saldo - b.CUTI.saldo) * arah;
    if (kunci === 'ph') return (a.PH.saldo - b.PH.saldo) * arah;
    const ka = kedaluwarsaTerdekat(a) ?? '9999-12-31';
    const kb = kedaluwarsaTerdekat(b) ?? '9999-12-31';
    return (ka < kb ? -1 : ka > kb ? 1 : 0) * arah;
  });
}

export function barisRingkasanSaldo(baris: SaldoRow[], ambangHari = 14, kini?: string) {
  return baris.map((r) => {
    const hitung = hitunganHangus(r, ambangHari, kini);
    return {
      nama: selBersih(r.nama),
      user_id: selBersih(r.user_id),
      ph_saldo: r.PH.saldo,
      cuti_saldo: r.CUTI.saldo,
      jatah_tahunan: r.CUTI.jatah_tahunan,
      hangus_jumlah: hitung.daftar.length,
      kedaluwarsa_terdekat: selBersih(hitung.terdekat ?? ''),
    };
  });
}

export function barisRiwayatSaldo(mutasi: MutasiItem[], pemilik?: { user_id: string; nama: string }) {
  return mutasi.map((m) => ({
    user_id: selBersih(pemilik?.user_id ?? ''),
    nama: selBersih(pemilik?.nama ?? ''),
    tanggal: selBersih(m.tanggal),
    jenis: selBersih(m.jenis),
    delta: m.delta,
    sumber: selBersih(m.sumber),
    catatan: selBersih(m.catatan),
    kedaluwarsa: selBersih(m.kedaluwarsa ?? ''),
  }));
}

export interface HasilValidasi {
  ok: boolean;
  delta?: number;
  salah?: string;
}

export function validasiAdjust(user: string, jenis: string, deltaStr: string, catatan: string): HasilValidasi {
  if (user.trim() === '' || deltaStr.trim() === '' || catatan.trim() === '') {
    return { ok: false, salah: 'Isi user, delta, dan catatan.' };
  }
  if (jenis !== 'CUTI' && jenis !== 'PH') {
    return { ok: false, salah: 'Jenis saldo harus CUTI atau PH.' };
  }
  const delta = Number(deltaStr.trim());
  if (!Number.isInteger(delta) || delta === 0 || delta < -365 || delta > 365) {
    return { ok: false, salah: 'Delta harus bilangan bulat -365..365 dan bukan 0.' };
  }
  return { ok: true, delta };
}

// Only PH earn rows (positive delta) carry an expiry worth correcting;
// every other mutation kind is rejected by the server.
export function isEarnPH(m: MutasiItem): boolean {
  return m.jenis === 'PH' && m.delta > 0;
}

const TANGGAL_POLA = /^\d{4}-\d{2}-\d{2}$/;

export function validasiKoreksiKedaluwarsa(mutasiId: string, catatan: string, kedaluwarsa: string): HasilValidasi {
  if (mutasiId.trim() === '') {
    return { ok: false, salah: 'Baris mutasi tidak dikenal.' };
  }
  if (catatan.trim() === '') {
    return { ok: false, salah: 'Catatan wajib diisi untuk koreksi kedaluwarsa.' };
  }
  if (kedaluwarsa.trim() !== '' && !TANGGAL_POLA.test(kedaluwarsa.trim())) {
    return { ok: false, salah: 'Kedaluwarsa harus tanggal YYYY-MM-DD atau dikosongkan.' };
  }
  return { ok: true };
}

export interface HasilParseImpor {
  ok: boolean;
  mutasi?: ImporMutasiItem[];
  salah?: string;
}

// Client-side structural check before the dry-run POST: the server still
// validates every row, this only catches malformed pastes early.
export function parseImporJson(teks: string): HasilParseImpor {
  if (teks.trim() === '') {
    return { ok: false, salah: 'Tempel array JSON mutasi lebih dulu.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(teks);
  } catch {
    return { ok: false, salah: 'Teks bukan JSON yang valid.' };
  }
  if (!Array.isArray(parsed)) {
    return { ok: false, salah: 'Isi harus array objek mutasi.' };
  }
  if (parsed.length === 0) {
    return { ok: false, salah: 'Array mutasi masih kosong.' };
  }
  if (parsed.length > 500) {
    return { ok: false, salah: 'Maksimal 500 baris dalam satu impor.' };
  }
  for (let i = 0; i < parsed.length; i++) {
    const r = parsed[i] as Partial<ImporMutasiItem>;
    const baris = `Baris ${i + 1}`;
    if (typeof r !== 'object' || r === null) {
      return { ok: false, salah: `${baris}: harus objek mutasi.` };
    }
    if (typeof r.user !== 'string' || r.user.trim() === '') {
      return { ok: false, salah: `${baris}: user wajib diisi.` };
    }
    if (r.jenis !== 'CUTI' && r.jenis !== 'PH') {
      return { ok: false, salah: `${baris}: jenis harus CUTI atau PH.` };
    }
    if (typeof r.jumlah !== 'number' || !Number.isInteger(r.jumlah) || r.jumlah === 0) {
      return { ok: false, salah: `${baris}: jumlah harus bilangan bulat bukan 0.` };
    }
    if (typeof r.tanggal !== 'string' || !TANGGAL_POLA.test(r.tanggal.trim())) {
      return { ok: false, salah: `${baris}: tanggal harus YYYY-MM-DD.` };
    }
    if (r.kedaluwarsa !== undefined && r.kedaluwarsa !== null && r.kedaluwarsa !== '') {
      if (typeof r.kedaluwarsa !== 'string' || !TANGGAL_POLA.test(r.kedaluwarsa.trim())) {
        return { ok: false, salah: `${baris}: kedaluwarsa harus YYYY-MM-DD, null, atau dikosongkan.` };
      }
    }
    if (r.catatan !== undefined && typeof r.catatan !== 'string') {
      return { ok: false, salah: `${baris}: catatan harus teks.` };
    }
    if (r.kunci !== undefined && typeof r.kunci !== 'string') {
      return { ok: false, salah: `${baris}: kunci harus teks.` };
    }
  }
  return { ok: true, mutasi: parsed as ImporMutasiItem[] };
}
