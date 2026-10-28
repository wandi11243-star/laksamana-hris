import type { MutasiItem, SaldoRow } from '@laksamana/api';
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
  const cari = q.trim().toLocaleLowerCase('id');
  if (cari === '') return baris;
  return baris.filter((r) => `${r.nama} ${r.user_id}`.toLocaleLowerCase('id').includes(cari));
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
