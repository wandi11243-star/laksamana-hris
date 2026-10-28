import type { MutasiItem, SaldoRow } from '@laksamana/api';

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

function selisihHari(dari: string, sampai: string): number {
  const a = new Date(`${dari}T00:00:00`);
  const b = new Date(`${sampai}T00:00:00`);
  const ms = b.getTime() - a.getTime();
  return Math.round(ms / 86_400_000);
}

function hariIni(): string {
  const kini = new Date();
  const b = String(kini.getMonth() + 1).padStart(2, '0');
  const h = String(kini.getDate()).padStart(2, '0');
  return `${kini.getFullYear()}-${b}-${h}`;
}

export function hitungHangusDekat(baris: SaldoRow, ambangHari = 14, kini?: string): SaldoRow['PH']['hangus_dekat'] {
  const today = kini ?? hariIni();
  return baris.PH.hangus_dekat.filter((h) => {
    const t = h.kedaluwarsa ?? h.tanggal;
    if (!t) return false;
    const sisa = selisihHari(today, t);
    return sisa >= 0 && sisa <= ambangHari;
  });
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

export function barisRingkasanSaldo(baris: SaldoRow[]) {
  return baris.map((r) => ({
    nama: r.nama,
    user_id: r.user_id,
    ph_saldo: r.PH.saldo,
    cuti_saldo: r.CUTI.saldo,
    jatah_tahunan: r.CUTI.jatah_tahunan,
    hangus_jumlah: r.PH.hangus_dekat.length,
    kedaluwarsa_terdekat: kedaluwarsaTerdekat(r) ?? '',
  }));
}

export function barisRiwayatSaldo(mutasi: MutasiItem[]) {
  return mutasi.map((m) => ({
    tanggal: m.tanggal,
    jenis: m.jenis,
    delta: m.delta,
    sumber: m.sumber,
    catatan: m.catatan,
    kedaluwarsa: m.kedaluwarsa ?? '',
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
