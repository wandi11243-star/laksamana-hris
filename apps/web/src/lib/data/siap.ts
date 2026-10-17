import { bacaJsonTersimpan, depStandar, KUNCI_MANIFES, type DepData } from './dep';
import { bacaLolos, muatManifes } from './manifes';
import type { ManifesData } from './tipe';
import { cekCepat } from './verifikasi';

export interface Kesiapan {
  siap: boolean;
  revAktif: string | null;
  pembaruan: boolean;
}

// Readiness without downloading: the new revision wins; a fully verified
// older revision keeps the app running with an update flag (D8).
export async function periksaKesiapan(m: ManifesData, dep: DepData = depStandar()): Promise<Kesiapan> {
  if ((await cekCepat(m, dep)).siap) return { siap: true, revAktif: m.rev, pembaruan: false };
  const lolos = bacaLolos(dep);
  if (lolos && lolos.rev !== m.rev && (await cekCepat(lolos, dep)).siap) {
    return { siap: true, revAktif: lolos.rev, pembaruan: true };
  }
  return { siap: false, revAktif: null, pembaruan: false };
}

// Light gate for routes and camera screens (D11): manifest first, stored
// copies when offline. No migration here; the Siapkan screen does that.
export async function pemeriksaanCepat(dep: DepData = depStandar()): Promise<Kesiapan> {
  const dariJaringan = await muatManifes(dep).catch(() => null);
  const m = dariJaringan ?? bacaJsonTersimpan(KUNCI_MANIFES, dep) ?? bacaLolos(dep);
  if (!m) return { siap: false, revAktif: null, pembaruan: false };
  return periksaKesiapan(m, dep);
}
