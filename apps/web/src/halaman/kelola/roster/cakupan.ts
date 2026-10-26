import type { Shift } from '@laksamana/api';
import type { SelRoster } from '../roster-batch';

export function hitungCakupan(
  hari: string[], kru: string[], shift: Shift[], isi: (u: string, d: string) => SelRoster | undefined,
): Array<{ hari: string; jumlah: Array<{ kode: string; jumlah: number }> }> {
  const kode = shift.filter((s) => !s.libur).map((s) => s.kode);
  return hari.map((d) => {
    const hitung = new Map(kode.map((k) => [k, 0]));
    for (const u of kru) {
      const sel = isi(u, d);
      if (sel && hitung.has(sel.t)) hitung.set(sel.t, (hitung.get(sel.t) ?? 0) + 1);
    }
    return { hari: d, jumlah: kode.map((k) => ({ kode: k, jumlah: hitung.get(k) ?? 0 })) };
  });
}
